/**
 * Ellie, Dec 30: "Make it more clear when smthg is one vs 2 servings. Default should be 1? If I put it in 2 can u divide the
 * amounts so it shows 1." A recipe keeps its amounts as they were written, for everything it makes. Only what's shown is
 * divided, so nothing saved changes and the numbers match the calories, which were always for one.
 */
import { joinAmount, parseIngredientLine, splitAmount } from "./parse-ingredient";
import { formatQuantity } from "./units";

/** A bigger batch is baking or meal prep: a ninth of an egg helps nobody, so it's shown whole. */
const MOST_SPLIT = 4;

/** How many servings the amounts on screen are for. */
export const shownFor = (makes: number) => (makes > MOST_SPLIT ? makes : 1);
/** What to multiply a recipe's written amounts by to show them. */
export const share = (makes: number) => shownFor(makes) / Math.max(1, makes);

const plural = (n: number) => `${Math.round(n * 10) / 10} serving${n === 1 ? "" : "s"}`;
/** The line over the ingredients. */
export const forServings = (makes: number) => (shownFor(makes) > 1 ? `For all ${plural(makes)}` : makes > 1 ? `For 1 serving · recipe makes ${makes}` : "For 1 serving");

const FRACTION: Record<string, number> = { "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8 };
const NUM = String.raw`\d+(?:[.,]\d+)?\s*[½⅓⅔¼¾⅛⅜⅝⅞]|\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?|[½⅓⅔¼¾⅛⅜⅝⅞]`;

function valueOf(text: string): number {
  const glyph = text.match(/[½⅓⅔¼¾⅛⅜⅝⅞]/)?.[0];
  const plain = text.replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/, "").replace(",", ".").trim();
  const over = plain.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  return (glyph ? FRACTION[glyph] : 0) + (over ? Number(over[1] ?? 0) + Number(over[2]) / Number(over[3]) : Number(plain || 0));
}

/** "171" → "57", "1 1/2" → "¾". Weights from 20 up are whole. */
const written = (n: number) => (n >= 20 ? String(Math.round(n)) : formatQuantity(n));

/** "muffins" → "muffin", once there's no more than one. */
function single(word: string): string {
  if (/(?:lea|loa|hal)ves$/i.test(word)) return `${word.slice(0, -3)}f`;
  if (/(?:ss|us|is)$/i.test(word) || !/[a-z]{2}s$/i.test(word)) return word;
  if (/[^aeiou]ies$/i.test(word) && !/(?:cook|brown|smooth)ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  return word.replace(/(ch|sh|x|o)es$/i, "$1").replace(/s$/i, "");
}
/** The word being counted: the last one before a comma or a bracket. */
const singleHead = (text: string) => text.replace(/^([^,(]*?)([\p{L}-]+)(\s*(?:[,(].*)?)$/u, (_, before: string, word: string, after: string) => before + single(word) + after);

function times(text: string, by: number): { text: string; one: boolean } {
  let biggest = 0;
  const out = text.replace(new RegExp(NUM, "g"), (n) => {
    const next = valueOf(n) * by;
    biggest = Math.max(biggest, next);
    return written(next);
  });
  const one = biggest > 0 && biggest <= 1.0001;
  return { text: one ? out.replace(/[a-z]+/gi, single) : out, one };
}

/** "(3 muffins)", "(2 tbsp)", "(about 1 1/4 cups)": the same amount said another way. Not "(5 g each)" or a can's own size. */
const ALSO = new RegExp(String.raw`\(((?:about\s+|~\s*)?)(${NUM})(\s*)([a-z]+)([^)]*)\)`, "gi");
const brackets = (rest: string, by: number) =>
  rest.replace(ALSO, (all, about: string, n: string, gap: string, unit: string, more: string, at: number) => {
    if (at === 0 || /\b(?:each|per|apiece|inch(?:es)?|cm|mm)\b/i.test(unit + more)) return all;
    const next = valueOf(n) * by;
    return `(${about}${written(next)}${gap}${next <= 1.0001 ? single(unit) : unit}${more})`;
  });

/** An ingredient line for a share of the recipe: "171 g English muffin (3 muffins)" by a third is "57 g English muffin (1 muffin)". */
export function portion(line: string, by: number): string {
  if (Math.abs(by - 1) < 1e-6) return line;
  const { amount, rest } = splitAmount(line);
  if (!amount) return line;
  const now = times(amount, by);
  const food = brackets(rest, by);
  // "2 eggs": nothing but a number, so the food is what's counted.
  const counted = now.one && !/[a-z]/i.test(amount) && (parseIngredientLine(line).quantity ?? 0) > 1;
  return joinAmount(now.text, counted ? singleHead(food) : food);
}

/** The other way, for a line edited while a share of it was showing. Whatever wasn't touched keeps the recipe's own words. */
export function unportion(line: string, saved: string, by: number): string {
  if (Math.abs(by - 1) < 1e-6) return line;
  const shown = portion(saved, by);
  if (line.trim() === shown.trim()) return saved;
  const [now, was, own] = [splitAmount(line), splitAmount(shown), splitAmount(saved)];
  // The amount field shows "1/2" for "0.5" and so on, so compare what they come to.
  const same = now.amount === was.amount;
  return joinAmount(same ? own.amount : times(now.amount, 1 / by).text, now.rest === was.rest ? own.rest : brackets(now.rest, 1 / by));
}
