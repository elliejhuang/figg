/** Hearts, mutes and deletes (Ellie, Jan 1 2027): what each tap saves, and what Claude is told. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { afterTap, sayOf } from "../../src/lib/plan/dish-say";
import { buildCopyText, EMPTY_STATE, noMore, reusable } from "../../src/lib/plan/checkin";
import { muteUntil, type DishVerdict } from "../../src/lib/plan/types";

const today = "2027-01-01";
const again = { verdict: "again", reasons: [], note: "" };
const gone = { verdict: "no", reasons: [], note: "" };
const rated = (title: string, rating: number) => ({ title, rating, date: "2026-12-15", thisWeek: false });
const said = (title: string, v: Partial<DishVerdict>): DishVerdict => ({ key: title.toLowerCase(), title, verdict: "no", reasons: [], note: "", ...v });

test("a mute lasts 28 days, over a month's end and a leap day", () => {
  assert.equal(muteUntil(today), "2027-01-29");
  assert.equal(muteUntil("2028-02-10"), "2028-03-09");
  assert.equal(muteUntil("2026-12-20"), "2027-01-17");
});

test("each tap saves one thing, and the same tap again takes it back", () => {
  const high = { low: false, today };
  assert.deepEqual(afterTap("love", null, high), again);
  assert.deepEqual(afterTap("mute", "love", high), { ...gone, until: "2027-01-29" });
  assert.deepEqual(afterTap("delete", "mute", high), gone);
  for (const tap of ["love", "mute", "delete"] as const) assert.equal(afterTap(tap, tap, high), null);
});

test("with low stars, turning a delete or a mute off is said outright, and deleting again is left to the stars", () => {
  const low = { low: true, today };
  assert.deepEqual(afterTap("delete", "delete", low), again);
  assert.deepEqual(afterTap("mute", "mute", low), again);
  assert.equal(afterTap("delete", "love", low), null);
  assert.deepEqual(afterTap("delete", "love", { ...low, kept: { reasons: ["Sick of it"], note: "" } }), { ...gone, reasons: ["Sick of it"] });
});

test("what's lit: a tap wins over the stars", () => {
  const verdicts = [said("Soup", { until: "2027-01-29" }), said("Chili", {}), said("Ramen", { verdict: "again" })];
  const off = noMore([rated("Soup", 5), rated("Kale bowl", 1), rated("Ramen", 2)], verdicts);
  assert.deepEqual(["soup", "chili", "ramen", "kale bowl", "toast"].map((k) => sayOf(k, off, verdicts)), ["mute", "delete", "love", "delete", null]);
});

test("the copy puts a muted dish and a loved one in lines of their own, and a muted one isn't up for reuse", () => {
  const verdicts = [said("Soup", { until: "2027-01-29" }), said("Ramen", { verdict: "again" }), said("Stew", { verdict: "again" }), said("Chili", {})];
  const ratings = [rated("Soup", 5), rated("Ramen", 2), rated("Stew", 5)];
  const saved = ["Soup", "Stew"].map((title) => ({ title, servings: 1, calories: 1, proteinG: 1, carbsG: 1, fatG: 1, fiberG: 1, known: true }));
  const text = buildCopyText(EMPTY_STATE, [], new Date(2027, 0, 1), 0, { missed: [], targets: "", ratings, verdicts });
  const line = (start: string) => text.split("\n").find((l) => l.startsWith(start));
  assert.equal(line("Muted for now:"), "Muted for now: Soup (not before Jan 29)");
  assert.equal(line("I'd love these again:"), "I'd love these again: Stew");
  assert.equal(line("Recipes I don't like:"), "Recipes I don't like: Chili");
  assert.match(line("Rated low, but I'd have them again")!, /Ramen/);
  assert.deepEqual(reusable(EMPTY_STATE, saved, [], ratings, verdicts).map((r) => r.title), ["Stew"]);
});
