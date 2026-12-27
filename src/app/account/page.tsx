import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { people } from "@/db/schema";
import { accountsOn, FIRST_PERSON, me, signedIn } from "@/lib/auth/me";
import { Account } from "./account";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  if (!accountsOn()) redirect("/profile");
  await me();
  const person = (await signedIn())!;
  const invited = person.canInvite
    ? await db.select({ id: people.id, email: people.email, name: people.name, joinedAt: people.joinedAt }).from(people).where(eq(people.invitedById, person.id)).orderBy(desc(people.id))
    : [];
  return (
    <Account
      name={person.name ?? ""}
      email={person.email ?? ""}
      canInvite={person.canInvite}
      canDelete={person.id !== FIRST_PERSON}
      invited={invited.map((p) => ({ id: p.id, email: p.email ?? "", name: p.name, joined: !!p.joinedAt }))}
    />
  );
}
