import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { hasVoice, me } from "@/lib/auth/me";
import { VoiceLog } from "./voice-log";

export const metadata: Metadata = { title: "What voice mode heard" };

export const dynamic = "force-dynamic";

export default async function VoiceLogPage() {
  if (!hasVoice(await me())) redirect("/");
  return <VoiceLog />;
}
