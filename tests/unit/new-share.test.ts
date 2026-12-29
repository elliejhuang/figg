import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_STATE, buildCopyText, reviveState } from "../../src/lib/plan/checkin";
import { newLabel, snapNew } from "../../src/lib/plan/new-share";

const copy = (newShare: number) => buildCopyText({ ...EMPTY_STATE, newShare }, [], new Date("2026-12-30T12:00:00"), 0);

test("Claude is told the share of new recipes that's on the slider", () => {
  assert.match(copy(40), /New recipes: 40%\. Of the different recipes in the week, about 4 in 10 should be ones I haven't had before/);
  assert.match(copy(0), /New recipes: 0%\. Only plan recipes I've had before/);
  assert.match(copy(100), /New recipes: 100%\. Every meal should be a recipe I haven't had before/);
  assert.doesNotMatch(copy(100), /about 10 in 10/);
});

test("it's kept on the phone, and anything odd goes back to the usual", () => {
  assert.equal(reviveState(JSON.stringify({ ...EMPTY_STATE, newShare: 0 })).newShare, 0);
  assert.equal(reviveState("{}").newShare, EMPTY_STATE.newShare, "saved before the slider");
  assert.equal(reviveState('{"newShare":"lots"}').newShare, EMPTY_STATE.newShare);
  assert.equal(reviveState('{"newShare":147}').newShare, 100);
});

test("steps of ten, and words at the ends", () => {
  assert.deepEqual([-20, 4, 36, 104].map(snapNew), [0, 0, 40, 100]);
  assert.deepEqual([0, 50, 100].map(newLabel), ["All old favorites", "50% new recipes", "Everything new"]);
});
