import assert from "node:assert/strict";
import { test } from "node:test";
import { pastWords } from "../../src/lib/plan/checkin";

test("past notes for one box: today and empty weeks left out, words left in for weeks shown once", () => {
  const all = [
    { day: "2026-12-28", how: "Now", leftovers: "", notes: "" },
    { day: "2026-12-21", how: "Same", leftovers: "", notes: "Soup" },
    { day: "2026-12-14", how: "Same", leftovers: "", notes: "" },
    { day: "2026-12-07", how: "Older", leftovers: "", notes: "" },
  ];
  assert.deepEqual(pastWords(all, "how", "2026-12-28"), [{ day: "2026-12-21", words: "Same" }, { day: "2026-12-07", words: "Older" }]);
  assert.deepEqual(pastWords(all, "notes", "2026-12-28"), [{ day: "2026-12-21", words: "Soup" }]);
  assert.deepEqual(pastWords(all, "leftovers", "2026-12-28"), []);
});
