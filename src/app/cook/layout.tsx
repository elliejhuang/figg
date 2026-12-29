import { redirect } from "next/navigation";
import { hasVoice, me } from "@/lib/auth/me";

// Who's asking decides it, so none of these pages can be made ahead of time.
export const dynamic = "force-dynamic";

/** Everything under /cook is voice mode. Someone without it, following an old link, lands on their plan. */
export default async function CookLayout({ children }: { children: React.ReactNode }) {
  if (!hasVoice(await me())) redirect("/");
  return children;
}
