import { notFound } from "next/navigation";
import { FindPeople } from "@/components/friends/find-people";
import { accountsOn, me } from "@/lib/auth/me";
import { findPeople } from "@/lib/friends/server";

export const dynamic = "force-dynamic";

export default async function FindPeoplePage({ searchParams }: PageProps<"/friends/find">) {
  if (!accountsOn()) notFound();
  await me();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  return <FindPeople people={(await findPeople(query)) ?? []} query={query} />;
}
