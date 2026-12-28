/** Ellie, Dec 28: "add a few more goal options that aren't weight loss focused". */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_STATE, GOALS, buildCopyText, reviveState, type CheckinState } from "../../src/lib/plan/checkin";

const copy = (p: Partial<CheckinState>) => buildCopyText({ ...EMPTY_STATE, ...p }, [], new Date("2026-12-28T12:00:00"), 0);
const NO_DEFICIT = /don't plan a calorie deficit/;

test("the new goals are kept when saved", () => {
  const goals = ["Eat more plants", "Sleep better", "Gut health", "Try new foods"];
  for (const g of goals) assert.ok((GOALS as readonly string[]).includes(g));
  assert.deepEqual(reviveState(JSON.stringify({ goals })).goals, goals);
});

test("Claude is told what a new goal means for the meals", () => {
  assert.match(copy({ goals: ["Build muscle", "Gut health"] }), /^Goals: Build muscle, Gut health \(plenty of fiber.*\)$/m);
});

test("an old calorie deficit doesn't carry over once losing fat isn't a goal", () => {
  assert.match(copy({ goals: ["Gut health"] }), NO_DEFICIT);
  assert.doesNotMatch(copy({ goals: ["Lose fat", "Gut health"] }), NO_DEFICIT);
  assert.doesNotMatch(copy({ goals: ["Gut health"], otherGoal: "Lose 5 lb" }), NO_DEFICIT);
  assert.doesNotMatch(copy({}), NO_DEFICIT);
});
