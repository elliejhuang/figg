/**
 * How much of next week should be recipes she hasn't had (Ellie, Dec 29: "how much new recipes you want to try versus old
 * ones"), in steps of ten percent. What the slider shows is what Claude is told.
 */
export const NEW_STEP = 10;
export const NEW_DEFAULT = 30;

/** To the nearest step, and never past either end. */
export const snapNew = (percent: number) => Math.min(100, Math.max(0, Math.round(percent / NEW_STEP) * NEW_STEP));
export const reviveNew = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? snapNew(v) : NEW_DEFAULT);

/** The number in words, on the card and read aloud. */
export const newLabel = (percent: number) => (percent === 0 ? "All old favorites" : percent === 100 ? "Everything new" : `${percent}% new recipes`);

export function newShareLine(percent: number): string {
  if (percent === 100) return "New recipes: 100%. Every meal should be a recipe I haven't had before. Don't bring back old ones this week, even ones I rated 4 or 5.";
  const short = "If there aren't enough of those, fill in with new ones.";
  if (percent === 0) return `New recipes: 0%. Only plan recipes I've had before. ${short}`;
  return `New recipes: ${percent}%. Of the different recipes in the week, about ${percent / 10} in 10 should be ones I haven't had before, and the rest ones I've had. Count a recipe once however often it's eaten, and don't count alternates. ${short}`;
}
