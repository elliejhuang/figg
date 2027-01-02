import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { people } from "@/db/schema";
import { FIRST_PERSON, me, myName, signedIn } from "@/lib/auth/me";
import { KeepFace } from "@/components/profile-picture";
import { getMyFace } from "@/lib/friends/server";
import { listNoMore } from "@/lib/plan/server";
import { looksOf } from "@/lib/plan/dish-looks";
import { listRecipes } from "@/lib/queries";
import { Account } from "./account";

export const dynamic = "force-dynamic";

/** Edit profile. Without accounts there's nobody signed in, so it's only the fig, its plate, the page's colour, the name and About me. */
export default async function AccountPage() {
  await me();
  const person = await signedIn();
  const invited = person?.canInvite
    ? await db.select({ id: people.id, email: people.email, name: people.name, joinedAt: people.joinedAt }).from(people).where(eq(people.invitedById, person.id)).orderBy(desc(people.id))
    : [];
  const face = await getMyFace();
  const noMore = await listNoMore();
  return (
    <>
    {face && <KeepFace saved={face} />}
    <Account
      name={await myName()}
      noMore={noMore}
      looks={noMore.length ? looksOf(await listRecipes()) : {}}
      signedIn={
        person && {
          email: person.email ?? "",
          canInvite: person.canInvite,
          canDelete: person.id !== FIRST_PERSON,
          invited: invited.map((p) => ({ id: p.id, email: p.email ?? "", name: p.name, joined: !!p.joinedAt })),
        }
      }
    />
    </>
  );
}
