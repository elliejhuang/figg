/**
 * Dishes she said "Not now" to putting on the wheel, kept on this device. A dish cooked four times in a week would otherwise
 * be asked about four times. "Add to wheel" in History stays, whenever she changes her mind.
 */
const KEY = "recipe-box:not-now@1";
const KEEP_MS = 60 * 24 * 60 * 60 * 1000;

function read(): Record<string, number> {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
    return Object.fromEntries(Object.entries(all ?? {}).filter(([, at]) => typeof at === "number" && Date.now() - at < KEEP_MS));
  } catch {
    return {};
  }
}
export const saidNotNow = (recipeId: number) => recipeId in read();
export function sayNotNow(recipeId: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [recipeId]: Date.now() }));
  } catch {
    /* Storage full or off: it just asks again. */
  }
}
