import { notFound, redirect } from "next/navigation";
import { FriendProfile } from "@/components/friends/friend-profile";
import { accountsOn, me } from "@/lib/auth/me";
import { getProfile } from "@/lib/friends/server";

export const dynamic = "force-dynamic";

export default async function FriendPage({ params }: PageProps<"/friends/[id]">) {
  if (!accountsOn()) notFound();
  await me();
  const profile = await getProfile(Number((await params).id));
  if (!profile) notFound();
  if (profile.mine) redirect("/profile");
  return <FriendProfile {...profile} />;
}
