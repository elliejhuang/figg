import { notFound } from "next/navigation";
import { Feed } from "@/components/friends/feed";
import { dayOf } from "@/components/friends/when";
import { KeepFace } from "@/components/profile-picture";
import { accountsOn, me } from "@/lib/auth/me";
import { getFeed, getMyFace } from "@/lib/friends/server";

export const dynamic = "force-dynamic";

const PAGE = 30;

/** What the people you follow have made. Only with accounts on. */
export default async function FriendsPage({ searchParams }: PageProps<"/friends">) {
  if (!accountsOn()) notFound();
  await me();
  const show = Math.max(PAGE, Number((await searchParams).show) || 0);
  const [feed, face] = await Promise.all([getFeed(show), getMyFace()]);
  if (!feed) notFound();
  return (
    <>
      {face && <KeepFace saved={face} />}
      <Feed serverToday={dayOf(new Date())} {...feed} next={show + PAGE} />
    </>
  );
}
