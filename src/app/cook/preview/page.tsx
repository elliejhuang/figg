import { redirect } from "next/navigation";
import { hasVoice, me } from "@/lib/auth/me";
import { CookPreview } from "./cook-preview";

export const dynamic = "force-dynamic";

/** Voice mode on a made-up dinner. */
export default async function CookPreviewPage() {
  if (!hasVoice(await me())) redirect("/");
  return <CookPreview />;
}
