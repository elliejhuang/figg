/** Hearts, mutes and deletes (Ellie, Jan 1 2027): what each tap saves, and what Claude is told. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { afterTap, saidNow, sayOf } from "../../src/lib/plan/dish-say";
import { cautiousToday } from "../../src/lib/mcp/guard";
import { latestSaves } from "../../src/lib/plan/latest-save";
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
  assert.deepEqual(afterTap("mute", null, high), { ...gone, until: "2027-01-29" });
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

test("a mute keeps the heart: it comes back when the mute ends, or is turned off", () => {
  const high = { low: false, today };
  assert.deepEqual(afterTap("mute", "love", high), { ...gone, until: "2027-01-29", then: "again" });
  assert.deepEqual(afterTap("mute", "mute", { ...high, kept: { reasons: [], note: "", then: "again" } }), again);
  assert.equal(afterTap("delete", "mute", high)!.then, undefined);
  // Low stars alone would delete it the day its mute ends, and she only meant "not for a while".
  for (const now of ["love", "delete"] as const) assert.equal(afterTap("mute", now, { low: true, today })!.then, "again");
});

test("a mute is over once its day has begun everywhere, never on her evening before", () => {
  const row = (verdict: "again" | "no", until: string | null) => ({ verdict, reasons: [], note: "", until });
  const at = (iso: string) => cautiousToday(new Date(iso));
  const evening = at("2027-01-29T03:30:00Z"); // 10:30pm on Jan 28 in New York
  assert.deepEqual(saidNow(row("no", "2027-01-29"), evening), { ...gone, until: "2027-01-29" });
  assert.deepEqual(saidNow(row("again", "2027-01-29"), evening), { ...gone, until: "2027-01-29", then: "again" });
  assert.equal(saidNow(row("no", "2027-01-29"), at("2027-01-29T12:00:00Z")), null);
  assert.deepEqual(saidNow(row("again", "2027-01-29"), at("2027-01-29T12:00:00Z")), again);
  assert.deepEqual(saidNow(row("no", null), evening), gone);
});

test("a save that fails goes back to what was really saved, and never over a newer tap", async () => {
  const shown: Record<string, string> = {};
  const save = latestSaves<string>();
  const sends: { ok(): void; no(): void }[] = [];
  const tap = (key: string, now: string, next: string) => {
    shown[key] = next;
    return save(key, now, next, () => new Promise<void>((ok, no) => sends.push({ ok, no: () => no(new Error("offline")) })), (kept) => void (shown[key] = kept));
  };
  const soup = tap("soup", "none", "mute");
  const stew = tap("stew", "none", "love");
  sends[0].no();
  sends[1].ok();
  assert.deepEqual([await soup, await stew], [false, true]);
  assert.deepEqual(shown, { soup: "none", stew: "love" }, "another dish tapped since doesn't matter");

  const [one, two] = [tap("soup", "none", "mute"), tap("soup", "mute", "delete")];
  sends[2].no();
  await one;
  assert.equal(shown.soup, "delete", "the newer tap stays");
  sends[3].no();
  await two;
  assert.equal(shown.soup, "none", "back past the one that never saved");

  const [three, four] = [tap("soup", "none", "mute"), tap("soup", "mute", "love")];
  sends[4].ok();
  await three;
  sends[5].no();
  await four;
  assert.equal(shown.soup, "mute", "back to the one that did");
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
