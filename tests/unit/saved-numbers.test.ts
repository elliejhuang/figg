/** Ellie, Dec 28: Claude's plan said it "couldn't see your saved recipes, so the macros on reused meals are my estimates". */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCopyText, EMPTY_STATE, type HistoryMeal } from "../../src/lib/plan/checkin";
import { dayTotals, parseWeek, withSavedNumbers } from "../../src/lib/plan/format";
import { CLAUDE_PROMPT } from "../../src/lib/plan/prompt";
import type { SavedNumbers } from "../../src/lib/plan/types";

const saved = (title: string, more: Partial<SavedNumbers> = {}): SavedNumbers => ({ title, servings: 2, calories: 512.4, proteinG: 41, carbsG: null, fatG: 18, fiberG: 6, known: true, ...more });
const made = (id: number, title: string, date: string, rating: number | null = null): HistoryMeal =>
  ({ id, title, date, rating, period: "dinner", minutes: 20, note: null, photoUrl: null, recipeId: id, inRotation: true, thisWeek: false });
const copy = (list: SavedNumbers[], history: HistoryMeal[] = [], state = {}) =>
  buildCopyText({ ...EMPTY_STATE, ...state }, [], new Date("2026-12-28T12:00:00"), 0, {
    missed: [], targets: "", saved: list, history, ratings: history.flatMap((h) => (h.rating ? [{ ...h, rating: h.rating }] : [])),
  }).replace(CLAUDE_PROMPT, "");

test("the copy lists saved recipes with Figg's numbers, last made first", () => {
  const text = copy([saved("Apple oats"), saved("Beef bowl")], [made(1, "Beef bowls", "2026-12-20", 5)]);
  assert.ok(text.includes("- Beef bowl: 512 / 41 / ? / 18 / 6, makes 2\n- Apple oats: 512 / 41 / ? / 18 / 6, makes 2\n"), text);
});

test("it leaves out options never made, disliked, deleted and left-out dishes", () => {
  const history = [made(1, "Kale bowl", "2026-12-20", 1), made(2, "Fish pie", "2026-12-20"), made(3, "Soup", "2026-12-20")];
  const text = copy(
    [saved("Never made", { known: false }), saved("Kale bowl"), saved("Fish pie"), saved("Soup"), saved("Old wheel one"), saved("Tacos")],
    history, { deleted: ["fish pie", "old wheel one"], leftOut: [2, 3] },
  );
  assert.deepEqual(text.match(/^- .* makes 2$/gm), ["- Tacos: 512 / 41 / ? / 18 / 6, makes 2"]);
});

test("with nothing saved there's no empty heading", () => assert.ok(!copy([]).includes("My saved recipes")));

test("the preview's day totals use the saved numbers, for leftovers too, and Claude's for a new dish", () => {
  const meal = (id: string, title: string, more = {}) => ({ id, date: "2026-12-28", period: "dinner", title, macros: { calories: 100, protein_g: 10, fat_g: 1 }, ...more });
  const r = parseWeek(JSON.stringify({ format: "recipe-box/week@1", week_of: "2026-12-28", meals: [meal("a", "BEEF Bowls"), meal("b", "Lunch from last night", { leftover_of: "a" }), meal("c", "New dish")] }));
  assert.ok(r.ok);
  const [day] = dayTotals(withSavedNumbers(r.week, [saved("Beef bowl", { calories: 500 })]));
  assert.deepEqual([day.calories, day.protein], [1100, 92]);
});

test("the prompt tells Claude to copy those numbers", () => assert.match(CLAUDE_PROMPT, /copy its numbers into "macros" exactly/));
