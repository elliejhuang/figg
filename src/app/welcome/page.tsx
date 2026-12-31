import { KeepFace } from "@/components/profile-picture";
import { me, myName } from "@/lib/auth/me";
import { getMyFace } from "@/lib/friends/server";
import { Welcome } from "./welcome";

export const dynamic = "force-dynamic";

/** The first thing after a new person's name. Nothing sends anyone here again, and coming back does no harm. */
export default async function WelcomePage() {
  await me();
  const face = await getMyFace();
  return (
    <>
      {face && <KeepFace saved={face} />}
      <Welcome name={await myName()} />
    </>
  );
}
