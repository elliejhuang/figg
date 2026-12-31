"use server";

import { cookies } from "next/headers";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { and, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { people, photos, recipes, sessions } from "@/db/schema";
import { createAdminClient, PHOTO_BUCKET, photosEnabled } from "@/lib/supabase";
import { codeIsRight, emailCode, forgetEmail } from "./codes";
import { accountsOn, FIRST_PERSON, meOrNull, signedIn } from "./me";
import { cleanCode, cleanEmail, cleanName, CODE_EVERY_MS, CODE_TRIES, TRIES_RESET_MS } from "./rules";
import { hashToken, newToken, SESSION_COOKIE, SESSION_DAYS } from "./token";

type Result = { error?: string };

/**
 * Emails a code, if that person is invited. Whether they are is never said, and the sending happens after the answer has
 * gone, so the wait doesn't give it away either.
 */
export async function sendCode(rawEmail: string): Promise<Result> {
  if (!accountsOn()) return { error: "Accounts aren’t switched on." };
  const email = cleanEmail(rawEmail);
  if (!email) return { error: "Check the email address." };
  const now = Date.now();
  // Claimed in one step, so two taps can't send two.
  const [person] = await db
    .update(people)
    .set({
      codeSentAt: new Date(now),
      codeTries: sql`case when ${people.codeSentAt} is null or ${lt(people.codeSentAt, new Date(now - TRIES_RESET_MS))} then 0 else ${people.codeTries} end`,
    })
    .where(and(eq(people.email, email), or(isNull(people.codeSentAt), lt(people.codeSentAt, new Date(now - CODE_EVERY_MS)))))
    .returning({ id: people.id });
  if (person) after(() => emailCode(email).catch((e) => console.error("sign-in: the code wasn't sent", e)));
  return {};
}

/**
 * Checks the code and signs this device in. `named` says whether they've told us their name yet. If not, `name` is what they
 * were invited as, for them to keep or change. Nobody gets it without the code.
 */
export async function signIn(rawEmail: string, rawCode: string): Promise<Result & { named?: boolean; name?: string }> {
  if (!accountsOn()) return { error: "Accounts aren’t switched on." };
  const wrong = { error: "That code didn’t work. Check it, or send a new one." };
  const email = cleanEmail(rawEmail);
  const code = cleanCode(rawCode);
  if (!email || !code) return wrong;
  // Counted before it's checked, so tries sent all at once are counted too.
  const [person] = await db
    .update(people)
    .set({ codeTries: sql`${people.codeTries} + 1` })
    .where(and(eq(people.email, email), isNotNull(people.codeSentAt), lt(people.codeTries, CODE_TRIES)))
    .returning();
  if (!person || !(await codeIsRight(email, code))) return wrong;

  // The name an invite came with was somebody else's idea of it, so it isn't theirs until they say so.
  const invitedAs = person.joinedAt === null && person.invitedById !== null ? person.name : null;
  const now = new Date();
  const token = newToken();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.transaction(async (tx) => {
    await tx.update(people).set({ joinedAt: person.joinedAt ?? now, codeTries: 0, codeSentAt: null, ...(invitedAs && { name: null }) }).where(eq(people.id, person.id));
    await tx.delete(sessions).where(and(eq(sessions.personId, person.id), lt(sessions.expiresAt, now)));
    await tx.insert(sessions).values({ tokenHash: hashToken(token), personId: person.id, expiresAt });
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  return invitedAs ? { named: false, name: invitedAs } : { named: !!person.name };
}

/** The one thing here that works without accounts too: the profile has a name either way. */
export async function saveName(raw: string): Promise<Result> {
  const id = await meOrNull();
  if (id === null) return { error: "Sign in first." };
  const name = cleanName(raw);
  if (!name) return { error: "Type a name." };
  await db.update(people).set({ name }).where(eq(people.id, id));
  revalidatePath("/account");
  revalidatePath("/profile");
  return {};
}

/** Signs out this device only. */
export async function signOut(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  store.delete(SESSION_COOKIE);
}

/** Lets that email in. Nothing is sent: whoever invites them passes on the message themselves. */
export async function invite(rawEmail: string, rawName = ""): Promise<Result> {
  const person = await signedIn();
  if (!person?.canInvite) return { error: "You can’t invite people." };
  const email = cleanEmail(rawEmail);
  if (!email) return { error: "Check the email address." };
  const [added] = await db.insert(people).values({ email, name: cleanName(rawName), invitedById: person.id }).onConflictDoNothing().returning({ id: people.id });
  if (!added) return { error: "That email is already invited." };
  revalidatePath("/account");
  return {};
}

/** Takes an invite back, as long as they haven't joined. */
export async function takeBackInvite(id: number): Promise<void> {
  const person = await signedIn();
  if (!person?.canInvite || !Number.isInteger(id)) return;
  await db.delete(people).where(and(eq(people.id, id), eq(people.invitedById, person.id), isNull(people.joinedAt)));
  revalidatePath("/account");
}

/** Deletes everything this person has here: recipes, plans, lists, photos and sign-in. */
export async function deleteAccount(): Promise<Result> {
  const person = await signedIn();
  if (!person) return { error: "Sign in first." };
  // The first person's recipes are what the app was built around. Losing those shouldn't be two taps away.
  if (person.id === FIRST_PERSON) return { error: "This account can’t be deleted here." };
  const files = await db.select({ path: photos.storagePath }).from(photos).innerJoin(recipes, eq(photos.recipeId, recipes.id)).where(eq(recipes.ownerId, person.id));
  // Everything they own goes with the row.
  await db.delete(people).where(eq(people.id, person.id));
  (await cookies()).delete(SESSION_COOKIE);
  try {
    // Storage takes up to 1,000 at a time.
    for (let i = 0; photosEnabled() && i < files.length; i += 1000) {
      const { error } = await createAdminClient().storage.from(PHOTO_BUCKET).remove(files.slice(i, i + 1000).map((f) => f.path));
      if (error) throw error;
    }
    if (person.email) await forgetEmail(person.email);
  } catch (e) {
    console.error(`account ${person.id} is deleted, but some photo files or its sign-in email may be left`, e);
  }
  return {};
}
