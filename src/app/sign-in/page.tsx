import { redirect } from "next/navigation";
import { accountsOn, signedIn } from "@/lib/auth/me";
import { safeNextPath } from "@/lib/passcode";
import { Enter, SignIn } from "./sign-in";

export const dynamic = "force-dynamic";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next);
  if (!accountsOn()) redirect(next);
  const person = await signedIn();
  if (person?.name) return <Enter next={next} />;
  return <SignIn next={next} start={person ? "name" : "email"} />;
}
