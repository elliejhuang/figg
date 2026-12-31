/** What Claude is told not to plan again: what she said outright wins over the stars (Ellie, Dec 31). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCopyText, EMPTY_STATE, noMore } from "../../src/lib/plan/checkin";

const rated = (id: number, title: string, rating: number) => ({ id, title, rating, date: "2026-12-15", thisWeek: false });
const said = (title: string, verdict: "again" | "no", reasons: string[] = [], note = "") => ({ key: title.toLowerCase(), title, verdict, reasons, note });
const ratings = [rated(1, "Kale bowl", 2), rated(2, "Soup", 1), rated(3, "Chili", 5), rated(4, "Ramen", 4)];

test("low stars mean no more, until she says she'd have it again", () => {
  assert.deepEqual(noMore(ratings).map((d) => d.title), ["Kale bowl", "Soup"]);
  assert.deepEqual(noMore(ratings, [said("Soup", "again")]).map((d) => d.title), ["Kale bowl"]);
});

test("no more wins over five stars, and works for something never rated", () => {
  assert.deepEqual(noMore(ratings, [said("Chili", "no"), said("Oats", "no")]).map((d) => [d.title, d.rating]), [["Kale bowl", 2], ["Soup", 1], ["Chili", 5], ["Oats", null]]);
});

test("the copy says why, and never says both things about one dish", () => {
  const verdicts = [said("Chili", "no", ["Sick of it", "Didn’t like it"], "too\nsalty"), said("Soup", "again")];
  const text = buildCopyText(EMPTY_STATE, [], new Date(2026, 11, 27), 0, { missed: [], targets: "", ratings, verdicts });
  const line = (start: string) => text.split("\n").find((l) => l.includes(start)) ?? "";
  assert.match(line("Recipes I don't like"), /Chili \(5\/5, sick of it, didn't like it, "too \/ salty"\)/);
  assert.doesNotMatch(line("Recipes I don't like"), /Soup/);
  assert.match(line("I'd have them again"), /Soup/);
  assert.doesNotMatch(line("Rated in earlier weeks"), /Chili/);
  assert.match(line("Rated in earlier weeks"), /Ramen/);
});
