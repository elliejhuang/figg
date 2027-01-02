/** Ellie, Dec 30: a turkey sandwich with oranges "should just use my old turkey sandwich recipe and then like add oranges". */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dishKey } from "../../src/lib/dish-key";
import { buildCopyText, EMPTY_STATE, mealLine } from "../../src/lib/plan/checkin";
import { parseWeek, withSavedNumbers } from "../../src/lib/plan/format";
import { addedSteps, applyChanges, changeLabel, findSimilar, findVariant, scaleLine, variantMacros, type BookDish, type VariantDish } from "../../src/lib/plan/variant";

const book = (...dishes: BookDish[]) => new Map(dishes.map((d) => [dishKey(d.title), d]));
const saved = (title: string, lines: string[], steps: string[] = [], more: Partial<BookDish> = {}): BookDish => ({
  title, servings: 1, steps, known: true, slots: lines.map((line) => ({ options: [{ line, selected: true }] })),
  macros: { calories: 400, proteinG: 30, carbsG: 40, fatG: 10, fiberG: 5 }, ...more,
});
const dish = (title: string, lines: string[], steps: string[] = [], more: Partial<VariantDish> = {}): VariantDish => ({
  title, servings: 1, steps, ingredients: lines.map((item) => ({ item, swaps: [] })), macros: { calories: 420, protein_g: 30, fat_g: 10 }, ...more,
});
const said = (d: VariantDish, ...b: BookDish[]) => {
  const found = findVariant(d, book(...b));
  return found && `${found.of.title}: ${changeLabel(found.changes)}`;
};

const SANDWICH = ["2 slices whole wheat bread", "90 g deli turkey breast", "20 g cheddar cheese", "10 g mustard"];
const turkey = saved("Turkey sandwich", SANDWICH, ["Stack it."]);

test("something added is the old recipe plus that", () => {
  assert.equal(said(dish("Turkey sandwich with oranges", [...SANDWICH, "2 oranges"]), turkey), "Turkey sandwich: + oranges");
});

test("one thing in another's place is a swap", () => {
  const rest = ["1 turkey breakfast sausage link (25 g)", "1 large egg", "15 g baby spinach", "1 g cooking spray"];
  const muffin = saved("Breakfast sandwich with turkey sausage", ["1 whole wheat English muffin", ...rest], ["Brown the sausage.", "Toast the muffin."]);
  assert.equal(said(dish("Breakfast sandwich on a burger bun", ["1 whole wheat burger bun", ...rest], ["Brown the sausage.", "Toast the bun."]), muffin), "Breakfast sandwich with turkey sausage: Burger bun instead of English muffin");
  const burger = saved("Burger with sweet potato wedges and broccoli", ["113 g 93% lean ground beef, raw", "1 burger bun", "120 g sweet potato", "150 g broccoli florets"]);
  assert.equal(said(dish("Turkey burger with sweet potato wedges and broccoli", ["113 g ground turkey, 93% lean, raw", "1 burger bun", "120 g sweet potato", "150 g broccoli"]), burger), "Burger with sweet potato wedges and broccoli: Ground turkey instead of ground beef");
});

test("a swap and an addition together still count", () => {
  const base = ["3 English muffins", "330 g ground beef", "240 g marinara sauce", "90 g mozzarella"];
  assert.equal(
    said(dish("English muffin beef pizzas with salad", [...base, "240 g mixed greens", "300 g cherry tomatoes"], ["Brown beef."]), saved("English muffin beef pizzas with roasted broccoli", [...base, "450 g broccoli florets"], ["Roast broccoli.", "Brown beef."])),
    "English muffin beef pizzas with roasted broccoli: Mixed greens instead of broccoli · + cherry tomatoes",
  );
});

test("the same food under a slightly different name is the saved recipe, with nothing changed", () => {
  const lines = ["112 g chicken nuggets, frozen (4 oz)", "180 g sweet potato, raw", "200 g broccoli florets"];
  const found = findVariant(dish("Chicken nuggets with sweet potato wedges and broccoli", lines), book(saved("Chicken nuggets with sweet potato and broccoli", lines)));
  assert.deepEqual(found?.changes, []);
});

test("three changes, another way of cooking, or a much bigger portion is a new recipe", () => {
  assert.equal(said(dish("Turkey sandwich deluxe", [...SANDWICH, "1 orange", "20 g spinach", "30 g avocado"]), turkey), null);
  const rice = ["150 g chicken breast", "150 g cooked rice", "100 g broccoli"];
  assert.equal(said(dish("Chicken rice bake", [...rice, "20 g spinach"], ["Bake 30 min."]), saved("Chicken rice bowl", rice, ["Sear the chicken."])), null);
  assert.equal(said(dish("Turkey sandwich, extra turkey", ["2 slices whole wheat bread", "200 g deli turkey breast", "20 g cheddar cheese", "10 g mustard"]), turkey), null);
  assert.equal(said(dish("Turkey sandwich with oranges", [...SANDWICH, "1 orange"], [], { macros: { calories: 900, protein_g: 30, fat_g: 10 } }), turkey), null);
});

test("Claude can name the recipe when the titles don't match, but the ingredients still decide", () => {
  const yogurt = saved("Yogurt with banana", ["150 g Greek yogurt", "80 g banana"]);
  const berries = ["150 g Greek yogurt", "80 g blueberries"];
  assert.equal(said(dish("Yogurt with berries", berries), yogurt), null);
  assert.equal(said(dish("Yogurt with berries", berries, [], { variant_of: "yogurt with bananas" }), yogurt), "Yogurt with banana: Blueberries instead of banana");
  assert.equal(said(dish("Beef stew", ["300 g beef", "200 g carrots"], [], { variant_of: "Yogurt with banana" }), yogurt), null);
  assert.equal(said(dish("Turkey sandwich with oranges", [...SANDWICH, "1 orange"], [], { variant_of: "No such thing" }), turkey), "Turkey sandwich: + orange");
});

test("an option Claude only once offered isn't what a dish is matched to by name", () => {
  assert.equal(said(dish("Turkey sandwich with oranges", [...SANDWICH, "1 orange"]), { ...turkey, known: false }), null);
});

test("a swap the recipe already has is used as she wrote it", () => {
  const own = saved("Beef skillet", [], ["Brown beef."], { slots: [{ options: [{ line: "400 g ground beef", selected: true }, { line: "390 g ground turkey", selected: false }] }, { options: [{ line: "300 g broccoli", selected: true }] }] });
  const found = findVariant(dish("Turkey beef skillet", ["400 g ground turkey", "300 g broccoli"], ["Brown turkey."], { variant_of: "Beef skillet" }), book(own));
  assert.deepEqual(found?.changes, [{ kind: "swap", out: "400 g ground beef", line: "390 g ground turkey" }]);
});

test("what's added is in the amount the saved recipe makes", () => {
  const found = findVariant(dish("Turkey sandwich with oranges", ["4 slices whole wheat bread", "180 g deli turkey breast", "40 g cheddar cheese", "20 g mustard", "260 g oranges (2 medium)"], [], { servings: 2 }), book(turkey));
  assert.deepEqual(found?.changes, [{ kind: "add", line: "130 g oranges" }]);
  assert.equal(scaleLine("1 orange", 1), "1 orange");
});

test("the day's ingredients and steps have the change; the recipe's own rows don't", () => {
  const rows = [{ slot: null, name: "english muffin", raw: "1 English muffin", selected: true }, { slot: null, name: "egg", raw: "1 egg", selected: true }];
  const out = applyChanges(rows, [{ kind: "swap", out: "1 English muffin", line: "1 burger bun" }, { kind: "add", line: "2 oranges" }]);
  assert.deepEqual(out.filter((r) => r.selected).map((r) => r.raw), ["1 burger bun", "1 egg", "2 oranges"]);
  assert.ok(rows.every((r) => r.selected && r.slot === null));
  assert.deepEqual(applyChanges(rows, [{ kind: "out", out: "1 egg" }]).filter((r) => r.selected).map((r) => r.raw), ["1 English muffin"]);
  const kept = [...rows, { slot: "english muffin", name: "burger bun", raw: "1 burger bun", selected: false }];
  assert.deepEqual(applyChanges([{ ...kept[0], slot: "english muffin" }, ...kept.slice(1)], [{ kind: "swap", out: "1 English muffin", line: "1 burger bun" }]).filter((r) => r.selected).map((r) => r.raw), ["1 burger bun", "1 egg"]);
  // She has put oranges in the recipe herself since: not twice.
  const since = [...rows, { slot: null, name: "oranges", raw: "1 orange", selected: true }];
  assert.equal(applyChanges(since, [{ kind: "add", line: "2 oranges" }]).length, 3);
  assert.deepEqual(addedSteps([{ kind: "add", line: "2 oranges" }], { steps: ["Stack it. Peel the oranges and serve on the side."] }), ["With oranges: Peel the oranges and serve on the side."]);
});

test("numbers are the recipe's with the change worked in, or Claude's when the food isn't known", () => {
  const d = dish("Turkey sandwich with oranges", [...SANDWICH, "130 g oranges"]);
  const sum = variantMacros(turkey, [{ kind: "add", line: "130 g oranges" }], d);
  assert.ok(sum.calories > 440 && sum.calories < 480, String(sum.calories));
  assert.equal(variantMacros(turkey, [{ kind: "add", line: "30 g zorblax" }], d).calories, 420);
});

const week = (...meals: object[]) => {
  const r = parseWeek(JSON.stringify({ format: "recipe-box/week@1", week_of: "2026-12-28", meals: meals.map((m, i) => ({ id: `m${i}`, date: "2026-12-28", period: "lunch", servings: 1, macros: { calories: 420, protein_g: 30, fat_g: 10 }, ...m })) }));
  assert.ok(r.ok);
  return r.week;
};

test("the preview counts a variant the way Plan will, and a leftover of it", () => {
  const w = week({ title: "Turkey sandwich with oranges", variant_of: "Turkey sandwich", ingredients: [...SANDWICH, "130 g oranges"] }, { title: "The other half", leftover_of: "m0" }, { title: "Soup", variant_of: 7, ingredients: ["1 carrot"] });
  const { title, servings, known, slots, steps, macros } = turkey;
  const out = withSavedNumbers(w, [{ title, servings, known, slots, steps, ...macros! }]).meals.map((m) => m.macros.calories);
  assert.ok(out[0] > 440 && out[0] === out[1] && out[2] === 420, String(out));
});

test("Claude hears what's in each saved recipe, and what was different on the day", () => {
  const { title, servings, known, slots, steps, macros } = turkey;
  const text = buildCopyText(EMPTY_STATE, [], new Date("2026-12-28T12:00:00"), 0, { missed: [], targets: "", saved: [{ title, servings, known, slots, steps, ...macros! }] });
  assert.match(text, /- Turkey sandwich: 400 \/ 30 \/ 40 \/ 10 \/ 5, makes 1; bread, deli turkey breast, cheddar cheese, mustard\n/);
  assert.match(text, /"variant_of": null/);
  assert.equal(mealLine({ id: 1, date: "2026-12-28", period: "lunch", title, variant: "+ oranges", minutes: null, rating: 4, note: null, photoUrl: null }), "Monday lunch: Turkey sandwich (+ oranges) — rated 4/5");
});

test("several foods chosen for one part of the dish are each found", () => {
  const bowl = saved("Beef bowl", []);
  bowl.slots = [
    { options: [{ line: "1/4 cup rice", selected: true }] },
    { options: [{ line: "1/4 cup zucchini", selected: true }, { line: "1/4 cup bok choy", selected: false }, { line: "1/4 cup onions", selected: true }, { line: "1/4 cup peas", selected: true }] },
  ];
  assert.equal(said(dish("Beef bowl with an egg", ["1/4 cup rice", "1/4 cup zucchini", "1/4 cup onions", "1/4 cup peas", "1 egg"]), bowl), "Beef bowl: + egg");
});

/** Ellie, Jan 1: "it should ask if you want to merge it with a different recipe, if it's like somewhat similar". */
test("one she's adding is asked about when it's close to one she has, and not otherwise", () => {
  const near = (d: VariantDish, ...b: BookDish[]) => {
    const found = findSimilar(d, b);
    return found && `${found.of.title}: ${changeLabel(found.changes)}`;
  };
  assert.equal(near(dish("Turkey sandwich with oranges", [...SANDWICH, "2 oranges"]), turkey), "Turkey sandwich: + oranges");
  assert.equal(near(dish("Turkey sandwich deluxe", [...SANDWICH, "1 orange", "20 g spinach", "30 g avocado"]), turkey), "Turkey sandwich: + orange, spinach, avocado", "three is fine when she's asked");
  assert.equal(near(dish("Turkey sandwich supreme", [...SANDWICH, "1 orange", "20 g spinach", "30 g avocado", "1 egg"]), turkey), null);
  assert.equal(near(dish("My usual lunch", [...SANDWICH, "2 oranges"]), turkey), "Turkey sandwich: + oranges", "another name, the same food");
  assert.equal(near(dish("Turkey sandwich with oranges", []), turkey), "Turkey sandwich: ", "only a name so far");
  assert.equal(near(dish("Turkey soup", []), turkey), null);
  assert.equal(near(dish("Turkey sandwich", SANDWICH), turkey), null, "the same name is asked about as a repeat");
  assert.equal(near(dish("Turkey sandwich with oranges", [...SANDWICH, "2 oranges"]), { ...turkey, known: false }), null);
});
