/** What counts as an email, a name and a code. No database here, so it can be tested on its own. */

/** Lowercase and trimmed, or null when it isn't one. Only the shape is checked: the code proves the rest. */
export function cleanEmail(raw: unknown): string | null {
  const email = String(raw ?? "").trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email) ? email : null;
}

export function cleanName(raw: unknown): string | null {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 40).trim();
  return name || null;
}

/** Codes get pasted with spaces in them. */
export function cleanCode(raw: unknown): string | null {
  const code = String(raw ?? "").replace(/[\s-]/g, "");
  return /^\d{6,10}$/.test(code) ? code : null;
}

/** A new code at most this often, so nobody's inbox can be flooded. */
export const CODE_EVERY_MS = 60_000;
/** Wrong tries allowed, counted until an hour passes with no new code. Asking for another code doesn't reset it, or guessing would never end. */
export const CODE_TRIES = 10;
export const TRIES_RESET_MS = 60 * 60_000;

/** What an invited friend may ask of Claude in a month, since one key pays for everyone. */
export const MONTHLY = { read: 40, ask: 300 } as const;
export type AiKind = keyof typeof MONTHLY;

export const inviteMessage = (site: string, email: string) =>
  `Come cook with me on Figg. Open ${site} and sign in with ${email}. To keep it on your phone, tap Share, then Add to Home Screen.`;
