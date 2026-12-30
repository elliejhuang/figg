/**
 * Who is asking. Every read and write of someone's things starts here (server only).
 *
 * Accounts are switched on with ACCOUNTS=on. Without it the app is one person's, as it always was: everything belongs to
 * the first person and nobody signs in.
 */
import { cache } from "react";
import { redirect } from "next/navigation";
import { and, eq, gt, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { groceryLists, people, planMeals, planWeeks, recipes, sessions, type Person } from "@/db/schema";
import { hashToken, SESSION_COOKIE } from "./token";

/** The person who had the app before there were accounts. */
export const FIRST_PERSON = 1;

/**
 * Who can talk to the cooking screen: everyone. Ellie, Dec 29: "for friends unlock the voice mode again im just sending it
 * to a few". For only the first person again, make it `personId === FIRST_PERSON`: everyone else then gets the screen's
 * ingredients and steps.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept so it can be locked again in one place
export const hasVoice = (personId: number): boolean => true;

export const accountsOn = () => process.env.ACCOUNTS === "on";

/** The signed-in person, or null. Read once per page, however many queries ask. */
export const signedIn = cache(async (): Promise<Person | null> => {
  if (!accountsOn()) return null;
  // Loaded here, not at the top: scripts that seed the sandbox use this file outside Next.
  const { cookies } = await import("next/headers");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ person: people })
    .from(sessions)
    .innerJoin(people, eq(sessions.personId, people.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), isNotNull(people.joinedAt)));
  return row?.person ?? null;
});

/** The id everything is read and written under, or null when nobody is signed in. For routes, which answer 401. */
export async function meOrNull(): Promise<number | null> {
  return accountsOn() ? ((await signedIn())?.id ?? null) : FIRST_PERSON;
}

/** The same for pages and actions, which send a signed-out visitor to sign in. */
export async function me(): Promise<number> {
  return (await meOrNull()) ?? redirect("/sign-in");
}

/** What to call them, or "" until they've said. Works without accounts too, when it's the first person's. */
export async function myName(): Promise<string> {
  const [row] = await db.select({ name: people.name }).from(people).where(eq(people.id, await me()));
  return row?.name ?? "";
}

/* Things without an owner of their own belong to whoever has what they hang off. Each of these is a list of ids for `inArray`. */
export const recipesOf = (owner: number) => db.select({ id: recipes.id }).from(recipes).where(eq(recipes.ownerId, owner));
export const weeksOf = (owner: number) => db.select({ id: planWeeks.id }).from(planWeeks).where(eq(planWeeks.ownerId, owner));
export const groceryListsOf = (owner: number) => db.select({ id: groceryLists.id }).from(groceryLists).where(eq(groceryLists.ownerId, owner));

/** `where` for a plan meal: it's in one of this person's weeks. */
export const mealOf = (owner: number) => inArray(planMeals.weekId, weeksOf(owner));

export async function ownsRecipe(id: number): Promise<boolean> {
  const [row] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, id), eq(recipes.ownerId, await me())));
  return !!row;
}

export async function ownsGroceryList(id: number): Promise<boolean> {
  const [row] = await db.select({ id: groceryLists.id }).from(groceryLists).where(and(eq(groceryLists.id, id), eq(groceryLists.ownerId, await me())));
  return !!row;
}
