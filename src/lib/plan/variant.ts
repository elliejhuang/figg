/**
 * A dish that's one of her recipes with a small change: something added, or one thing in another's place.
 *
 * Ellie, Dec 30: "if it's just like turkey sandwich with oranges ... it should just use my old turkey sandwich recipe and
 * then like add oranges. Or if it's like just like swapping out one ingredient, you should just add that as a swap."
 *
 * What's different is counted, not scored as a percentage, which misfires on short recipes (yogurt with banana and yogurt
 * with berries are half alike, and one swap apart). Pure, so the import and its preview agree.
 */
import { dishKey } from "@/lib/dish-key";
import { estimateIngredient, foodName, isOptional, toGrams } from "@/lib/nutrition";
import { parseIngredientLine, splitAmount } from "@/lib/parse-ingredient";
import type { SlotOption } from "@/lib/slots";

/** `out` is the saved recipe's own line; `line` is what goes in, in the amount that recipe makes. */
export type Change = { kind: "add"; line: string } | { kind: "swap"; out: string; line: string; /** The plan put this swap on the recipe; it wasn't there before. */ kept?: boolean } | { kind: "out"; out: string };

type Macros = { calories: number; proteinG: number; carbsG: number | null; fatG: number; fiberG: number | null };
type DishMacros = { calories: number; protein_g: number; carbs_g?: number | null; fat_g: number; fiber_g?: number | null };
/** What a plan says about a dish, as much as matters here. */
export type VariantDish = { title: string; variant_of?: string | null; servings: number; ingredients: { item: string; swaps: string[] }[]; steps: string[]; macros: DishMacros };
/** A recipe she has. `macros` are null when it has none, or when the plan only just made it. */
export type BookDish = { title: string; servings: number; slots: { options: SlotOption[] }[]; steps: string[]; known: boolean; macros: Macros | null };

/** More changes than this is another recipe. */
const MOST = 2;

/* ------------------------------------------------------------------- foods --- */

// Words that say how a food comes, not what it is.
const HOW = new Set(
  ("lean fat free nonfat non low reduced lowfat sodium unsweetened plain raw cooked dry dried frozen fresh large small medium ripe baby whole wheat organic boneless skinless " +
    "sliced diced chopped minced shredded grated cubed halved crushed thinly florets floret link links triple zero oikos white jasmine basmati and with of the a an").split(" "),
);
const singular = (w: string) =>
  w.length < 4 || /(ss|us|is)$/.test(w) ? w : /ies$/.test(w) ? `${w.slice(0, -3)}y` : /(oes|ches|shes|sses|xes)$/.test(w) ? w.slice(0, -2) : w.replace(/s$/, "");
const wordsOf = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").match(/\p{L}+/gu) ?? [];
const nameIn = (line: string) => foodName(parseIngredientLine(line).name || line) || line;

/** Two lines with the same key are the same food, however it's cut or measured. */
export function foodKey(line: string): string {
  const all = wordsOf(nameIn(line)).map(singular);
  const kept = all.filter((w) => !HOW.has(w));
  return [...new Set(kept.length ? kept : all)].sort().join(" ");
}

// Always in the kitchen: never a difference.
const isBasic = (key: string) => /^(water|ice|salt|flaky salt|sea salt|pepper|black pepper|pepper salt|cooking spray|.*\boil\b.*)$/.test(key);
// Seasonings count only when there's room for them, so a missing pinch can't turn a variant into a new recipe.
const isSeasoning = (key: string) => /\b(cinnamon|cumin|paprika|oregano|dill|basil|thyme|rosemary|parsley|cilantro|seasoning|spice|powder|flake|chili|garlic|ginger|vanilla|extract|cornstarch|lemon juice|juice lemon|juice lime)\b/.test(key) && !/\b(protein|cocoa|coco)\b/.test(key);

const KINDS: [string, RegExp][] = [
  ["starch", /^(muffin|bun|bagel|bread|toast|tortilla|pita|roll|wrap|sourdough|rye|cracker|crackers|pretzel|chip|cake|rice|quinoa|farro|couscous|pasta|penne|spaghetti|noodle|ravioli|gnocchi|oat|barley|potato|squash|tot|fry)$/],
  ["protein", /^(beef|turkey|chicken|pork|lamb|bison|sausage|bacon|ham|steak|sirloin|salmon|tuna|cod|tilapia|fish|shrimp|tofu|tempeh|egg|nugget|patty|pepperoni|bean|lentil|chickpea|edamame)$/],
  ["dairy", /^(cheese|yogurt|skyr|kefir|milk|mozzarella|parmesan|parm|cheddar|feta|ricotta|cream|provolone|gouda)$/],
  ["fruit", /^(apple|banana|berry|strawberry|blueberry|raspberry|blackberry|clementine|orange|kiwi|pear|peach|mango|pineapple|grape|melon|cherry|date|plum|fig)$/],
  ["veg", /^(broccoli|spinach|kale|arugula|lettuce|romaine|green|greens|carrot|pepper|onion|tomato|cucumber|zucchini|pea|corn|cauliflower|cabbage|mushroom|asparagus|celery|beet|avocado|pickle|eggplant)$/],
  ["nut", /^(nut|walnut|almond|pistachio|pecan|cashew|peanut|butter|seed|chia|granola)$/],
  ["sauce", /^(ketchup|mustard|mayo|mayonnaise|salsa|sauce|marinara|honey|syrup|hummus|dressing|jam|pesto|siracha|sriracha|tzatziki)$/],
];
/** What sort of food it is, read from its last telling word: "cherry tomatoes" are a vegetable, "peanut butter" is a nut. */
function kindOf(line: string): string | null {
  for (const word of wordsOf(nameIn(line)).map(singular).reverse()) for (const [kind, re] of KINDS) if (re.test(word)) return kind;
  return null;
}

/* ------------------------------------------------------------------ method --- */

const WAYS: [string, RegExp][] = [
  ["oven", /\b(roast|bake|air[- ]?fry|oven|sheet[- ]pan)/i],
  ["pan", /\b(sear|saut|brown|scrambl|stir[- ]?fr|skillet|pan[- ]?fr|fry (?!er)|per side)/i],
  ["pot", /\b(simmer|stew|braise|slow[- ]cook|instant pot|pressure[- ]cook|soup)/i],
  ["grill", /\bgrill/i],
  ["blender", /\bblend/i],
];
const waysOf = (title: string, steps: string[]) => new Set(WAYS.filter(([, re]) => re.test([title, ...steps].join("\n"))).map(([way]) => way));
/** Cooked the same way: one may do something more (roast a side), but neither leaves the other's way out. A smoothie isn't a bowl. */
export function sameWay(a: Pick<BookDish, "title" | "steps">, b: Pick<BookDish, "title" | "steps">): boolean {
  if (!a.steps.length || !b.steps.length) return true;
  const [x, y] = [waysOf(a.title, a.steps), waysOf(b.title, b.steps)];
  if (x.has("blender") !== y.has("blender")) return false;
  return [...x].every((w) => y.has(w)) || [...y].every((w) => x.has(w));
}

/* ---------------------------------------------------------------- the match --- */

/** The same line for a recipe that makes `by` times as much. The measure in brackets would be wrong, so it goes. */
export function scaleLine(line: string, by: number): string {
  const { quantity, unit } = parseIngredientLine(line);
  if (Math.abs(by - 1) < 0.01 || quantity === null) return line;
  const { amount, rest } = splitAmount(line);
  if (!amount) return line;
  const n = quantity * by;
  return [String(n >= 20 ? Math.round(n) : Math.round(n * 100) / 100), unit, rest.replace(/\s*\([^)]*\d[^)]*\)/g, "")].filter(Boolean).join(" ");
}

const grams = (line: string) => toGrams({ ...parseIngredientLine(line), raw: line });

/** What makes `dish` out of `saved`: [] when it's the same dish, null when it's too different to be a variant. */
export function changesFrom(saved: Pick<BookDish, "title" | "servings" | "slots" | "steps">, dish: VariantDish, most = MOST): Change[] | null {
  if (!sameWay(saved, dish)) return null;
  const by = saved.servings / dish.servings;
  const slots = saved.slots.flatMap(({ options }) => {
    const keyed = options.map((o) => ({ ...o, key: foodKey(o.line) }));
    const on = keyed.filter((o) => o.selected);
    // Several chosen at once (zucchini, onions and peas) are as many foods, not one. What isn't chosen stays with the first.
    return on.length > 1 ? on.map((o, i) => ({ options: i ? [o] : [o, ...keyed.filter((x) => !x.selected)], used: false })) : [{ options: keyed, used: false }];
  });
  const lines = dish.ingredients.map(({ item }) => ({ line: scaleLine(item, by), key: foodKey(item) })).filter((l) => l.key && !isBasic(l.key));

  let shared = 0;
  let sameAmounts = true;
  const changes: Change[] = [];
  const have = new Set<string>();
  const fresh: typeof lines = [];
  for (const chosen of [true, false]) {
    for (const l of chosen ? lines : fresh.splice(0)) {
      // The same food for two parts of the dish is one difference at most.
      if (have.has(l.key)) continue;
      const slot = slots.find((s) => !s.used && s.options.some((o) => o.key === l.key && o.selected === chosen));
      if (!slot) {
        fresh.push(l);
        continue;
      }
      slot.used = true;
      have.add(l.key);
      const option = slot.options.find((o) => o.key === l.key && o.selected === chosen)!;
      const now = slot.options.find((o) => o.selected);
      if (chosen) {
        shared++;
        const [a, b] = [grams(option.line), grams(l.line)];
        if (a && b && (b / a > 1.5 || a / b > 1.5)) sameAmounts = false;
      } else changes.push(now ? { kind: "swap", out: now.line, line: option.line } : { kind: "add", line: option.line });
    }
  }
  const gone = slots
    .filter((s) => !s.used)
    .flatMap((s) => s.options.filter((o) => o.selected).slice(0, 1))
    .filter((o) => !isBasic(o.key) && !isSeasoning(o.key) && !isOptional({ raw: o.line, name: o.line }));
  const rest: Change[] = [];
  const seasonings: Change[] = [];
  for (const l of fresh) {
    if (have.has(l.key)) continue;
    have.add(l.key);
    if (isSeasoning(l.key)) {
      seasonings.push({ kind: "add", line: l.line });
      continue;
    }
    const kind = kindOf(l.line);
    const at = gone.findIndex((o) => kindOf(o.line) === kind);
    if (at >= 0) rest.push({ kind: "swap", out: gone.splice(at, 1)[0].line, line: l.line });
    else rest.push({ kind: "add", line: l.line });
  }
  changes.push(...rest, ...gone.map((o): Change => ({ kind: "out", out: o.line })));
  if (changes.length > most || shared < Math.max(1, changes.length)) return null;
  if (changes.length + seasonings.length <= most) changes.push(...seasonings);
  // Nothing swapped or added but a lot more of something: that's a change this can't say, so it stays its own recipe.
  return changes.length || sameAmounts ? changes : null;
}

const SMALL = new Set(["and", "with", "on", "in", "a", "an", "the", "of", "over", "w", "style"]);
const titleWords = (t: string) => new Set(dishKey(t).split(" ").filter((w) => !SMALL.has(w)));
/** How much of the shorter name is in the other, or 0 when that's a single word: "Turkey burger" and "Turkey soup" aren't kin. */
function kinship(a: string, b: string): number {
  const [x, y] = [titleWords(a), titleWords(b)];
  const both = [...x].filter((w) => y.has(w)).length;
  return both < 2 ? 0 : both / Math.min(x.size, y.size);
}

/**
 * The saved recipe a new dish belongs to, and what's different. The one Claude names comes first; either way the ingredients
 * decide. Without a name from Claude the titles have to be alike too, because showing the wrong recipe is worse than a second one.
 */
export function findVariant<T extends BookDish>(dish: VariantDish, book: Map<string, T>): { of: T; changes: Change[] } | null {
  const named = dish.variant_of ? book.get(dishKey(dish.variant_of)) : undefined;
  if (named) {
    const changes = changesFrom(named, dish);
    if (changes) return { of: named, changes };
  }
  // Much bigger or smaller than her recipe with those changes: the portions are another dish's, so the day's totals would be off.
  const alike = (of: T, changes: Change[]) => Math.abs(variantMacros(of, changes, dish).calories / Math.max(1, dish.macros.calories) - 1) <= 0.25;
  let best: { of: T; changes: Change[]; kin: number } | null = null;
  for (const of of book.values()) {
    const kin = of.known ? kinship(of.title, dish.title) : 0;
    if (kin < 0.5) continue;
    const changes = changesFrom(of, dish);
    if (changes && alike(of, changes) && (!best || changes.length < best.changes.length || (changes.length === best.changes.length && kin > best.kin))) best = { of, changes, kin };
  }
  return best && { of: best.of, changes: best.changes };
}

/** More than a variant may have, since she's asked and can skip it. */
export const MOST_ASKED = 3;

/**
 * The saved recipe a new one might belong with, to ask about before it's added (Ellie, Jan 1: "it should ask if you want to
 * merge it with a different recipe, if it's like somewhat similar"). One with only a name so far goes by its name.
 */
export function findSimilar<T extends BookDish>(dish: VariantDish, book: Iterable<T>): { of: T; changes: Change[] } | null {
  let best: { of: T; changes: Change[]; kin: number } | null = null;
  for (const of of book) {
    if (!of.known || dishKey(of.title) === dishKey(dish.title)) continue;
    const kin = kinship(of.title, dish.title);
    const bare = !dish.ingredients.length || !of.slots.length;
    const changes = bare ? (kin >= 0.5 ? [] : null) : changesFrom(of, dish, MOST_ASKED);
    // Under quite another name, it takes most of the same food.
    if (!changes || (kin < 0.5 && (changes.length > MOST || dish.ingredients.length < 4))) continue;
    if (!best || changes.length < best.changes.length || (changes.length === best.changes.length && kin > best.kin)) best = { of, changes, kin };
  }
  return best && { of: best.of, changes: best.changes };
}

/* ----------------------------------------------------------------- showing --- */

/** "2 whole wheat burger buns, toasted" is "burger buns". */
export function shortName(line: string): string {
  const name = nameIn(line);
  const at = line.toLowerCase().indexOf(name.toLowerCase());
  const words = (at >= 0 ? line.slice(at, at + name.length) : name).split(/\s+/);
  const kept = words.filter((w) => !HOW.has(w.toLowerCase().replace(/[^\p{L}]/gu, "")) && !/^\d+%?$/.test(w) && !/^(low|non|fat|reduced)-/i.test(w));
  return (kept.length ? kept : words).join(" ");
}

/** What the day's meal says under the recipe's name: "+ oranges", "Burger bun instead of English muffin", "No cheese". */
export function changeLabel(changes: Change[]): string {
  const added = changes.flatMap((c) => (c.kind === "add" ? [shortName(c.line)] : []));
  const said = [
    ...changes.flatMap((c) => (c.kind === "swap" ? [`${shortName(c.line)} instead of ${shortName(c.out)}`] : [])),
    ...changes.flatMap((c) => (c.kind === "out" ? [`no ${shortName(c.out)}`] : [])),
    ...(added.length ? [`+ ${added.join(", ")}`] : []),
  ].join(" · ");
  return said.charAt(0).toUpperCase() + said.slice(1);
}

export type VariantRow = { slot: string | null; name: string | null; raw: string; selected: boolean };

/** The saved recipe's rows with that day's changes. Her own edits since stay: only the changed lines differ. */
export function applyChanges(rows: VariantRow[], changes: Change[]): VariantRow[] {
  const out = rows.map(({ slot, name, raw, selected }) => ({ slot, name, raw, selected }));
  const chosen = (line: string) => out.find((r) => r.selected && r.raw === line) ?? out.find((r) => r.selected && foodKey(r.raw) === foodKey(line));
  for (const c of changes) {
    if (c.kind === "out") {
      const row = chosen(c.out);
      if (row) row.selected = false;
      continue;
    }
    // She has chosen it for good since.
    if (chosen(c.line)) continue;
    const old = c.kind === "swap" ? chosen(c.out) : undefined;
    const slot = old && (old.slot?.trim() || old.name || old.raw);
    const option = out.find((r) => r.raw === c.line && (!slot || r.slot === slot));
    if (old) old.selected = false;
    if (option) {
      option.selected = true;
      // Listed where the one it replaces was.
      if (old) out.splice(out.indexOf(old), 0, ...out.splice(out.indexOf(option), 1));
    } else {
      if (old) old.slot = slot!;
      out.splice(old ? out.indexOf(old) + 1 : out.length, 0, { slot: slot ?? null, name: parseIngredientLine(c.line).name, raw: c.line, selected: true });
    }
  }
  return out;
}

/** The recipe's steps don't know about what was added, so Claude's own words about it come last. */
export function addedSteps(changes: Change[], dish: Pick<VariantDish, "steps">): string[] {
  const sentences = dish.steps.flatMap((s) => s.split(/(?<=[.!])\s+/)).map((s) => s.trim()).filter(Boolean);
  return changes.flatMap((c) => {
    if (c.kind !== "add") return [];
    const words = foodKey(c.line).split(" ");
    const about = sentences.filter((s) => {
      const said = new Set(wordsOf(s).map(singular));
      return said.has(singular(wordsOf(shortName(c.line)).at(-1) ?? "")) || words.every((w) => said.has(w));
    });
    return about.length ? [`With ${shortName(c.line)}: ${about.slice(0, 2).join(" ")}`] : [];
  });
}

/** The recipe's own numbers with the changes worked in, or Claude's for the whole dish when a food can't be looked up. */
export function variantMacros(saved: Pick<BookDish, "macros" | "servings">, changes: Change[], dish: Pick<VariantDish, "macros">): Macros {
  const { macros: m } = dish;
  const claudes: Macros = { calories: m.calories, proteinG: m.protein_g, carbsG: m.carbs_g ?? null, fatG: m.fat_g, fiberG: m.fiber_g ?? null };
  if (!saved.macros) return claudes;
  const sum = { ...saved.macros };
  for (const c of changes) {
    for (const [line, sign] of [["line" in c ? c.line : null, 1], ["out" in c ? c.out : null, -1]] as const) {
      if (line === null) continue;
      const { macros, perServing } = estimateIngredient({ ...parseIngredientLine(line), raw: line });
      if (!macros) return claudes;
      const share = sign / (perServing ? 1 : saved.servings);
      const add = (now: number | null, more: number | null) => (now === null ? null : Math.max(0, now + (more ?? 0) * share));
      sum.calories = add(sum.calories, macros.calories)!;
      sum.proteinG = add(sum.proteinG, macros.proteinG)!;
      sum.fatG = add(sum.fatG, macros.fatG)!;
      sum.carbsG = add(sum.carbsG, macros.carbsG);
      sum.fiberG = add(sum.fiberG, macros.fiberG);
    }
  }
  return sum;
}
