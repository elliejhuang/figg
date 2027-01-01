/** The three things she can say about a dish: a heart, a mute, or no more. One place for what each tap means and saves. */
import type { NoMore } from "./checkin";
import { muteUntil, shortDate, type DishVerdict, type Say, type Verdict } from "./types";

/** What's said about a dish now. Low stars count as "delete" until she says otherwise; null is nothing either way. */
export function sayOf(key: string, off: NoMore[], verdicts: DishVerdict[] = []): Say | null {
  const d = off.find((x) => x.key === key);
  if (d) return offSay(d);
  return verdicts.some((v) => v.key === key && v.verdict === "again") ? "love" : null;
}
export const offSay = (d: NoMore): Say => (d.until ? "mute" : "delete");

/**
 * What a tap leaves behind; null saves nothing and lets the stars decide. Tapping what's lit turns it off, which for a dish
 * with 1 or 2 stars has to be said outright, or its stars would put it straight back. `kept` is why she deleted it, if she said.
 */
export function afterTap(tap: Say, now: Say | null, { low, today, kept }: { /** Its stars alone say no. */ low: boolean; today: string; kept?: Pick<Verdict, "reasons" | "note"> }): Verdict | null {
  const again: Verdict = { verdict: "again", reasons: [], note: "" };
  if (tap === now) return tap !== "love" && low ? again : null;
  if (tap === "love") return again;
  if (tap === "mute") return { verdict: "no", reasons: [], note: "", until: muteUntil(today) };
  const why = { reasons: kept?.reasons ?? [], note: kept?.note ?? "" };
  return low && !why.reasons.length && !why.note ? null : { verdict: "no", ...why };
}

/** What a dish's card says about it, in words, beside the buttons. */
export const sayLabel = (say: Say | null, until?: string | null) =>
  say === "love" ? "Plan it again" : say === "mute" ? (until ? `Muted until ${shortDate(until).replace(" ", "\u00a0")}` : "Muted") : say === "delete" ? "Deleted" : "";
