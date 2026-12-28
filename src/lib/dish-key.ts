/**
 * What makes two names the same dish. "Korean-style Beef & Rice Bowls" and "korean style beef and rice bowl" are one:
 * capitals, accents, punctuation, "&" and a plural "s" don't count. A different word does ("Turkey burger" isn't "Burger"),
 * because showing the wrong saved recipe is worse than showing a second one.
 */
export function dishKey(title: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .match(/[\p{L}\p{N}]+/gu);
  if (!words) return title.trim();
  return words.map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)).join(" ");
}
