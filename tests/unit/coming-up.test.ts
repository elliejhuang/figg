import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_STATE, buildCopyText, reviveState, type CheckinState } from "../../src/lib/plan/checkin";
import { isMarked, reviveDays, setDay, weekAhead } from "../../src/lib/plan/coming-up";

const wed = new Date("2026-12-30T12:00:00");
const copy = (p: Partial<CheckinState>, weekOf?: string) => buildCopyText({ ...EMPTY_STATE, ...p }, [], wed, 0, { missed: [], targets: "", weekOf });

test("the week ahead starts on the coming Monday, or after a plan that already covers it", () => {
  assert.deepEqual(weekAhead("2026-12-30"), ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"]);
  assert.equal(weekAhead("2027-01-03")[0], "2027-01-04", "Sunday");
  assert.equal(weekAhead("2027-01-04")[0], "2027-01-04", "Monday, nothing planned");
  assert.equal(weekAhead("2027-01-04", "2027-01-04")[0], "2027-01-11", "Monday, this week planned");
  assert.equal(weekAhead("2026-12-30", "2026-12-28")[0], "2027-01-04", "midweek, this week planned");
  assert.equal(weekAhead("2026-12-30", "2027-01-04")[0], "2027-01-11", "next week already planned");
  assert.equal(weekAhead("2026-12-30", "2027-01-05")[0], "2027-01-11", "a plan that doesn't start on a Monday");
});

test("Claude hears about each marked day by date, and nothing when there's nothing", () => {
  const text = copy({ days: { "2027-01-05": { marks: ["busy"], note: "" }, "2027-01-07": { marks: ["coffee", "dinner"], note: "with a friend\nat 3" }, "2026-12-29": { marks: ["lunch"], note: "" } } });
  assert.match(text, /Coming up in the week to plan \(Monday, Jan 4 to Sunday, Jan 10\):\n- Tuesday, Jan 5: really busy, so only super quick meals/);
  assert.match(text, /- Thursday, Jan 7: getting coffee out.*; eating dinner out, so don't plan dinner; with a friend \/ at 3\n/);
  assert.match(text, /can come in under the daily targets/);
  assert.doesNotMatch(text, /eating lunch out/, "a day outside the week");
  assert.doesNotMatch(text, /calendar connector/);
  assert.doesNotMatch(copy({}), /Coming up/);
});

test("the calendar is only mentioned when it's switched on", () => {
  const text = copy({ calendar: true });
  assert.match(text, /Coming up in the week to plan \(Monday, Jan 4 to Sunday, Jan 10\):\nBefore you plan, look at my calendar for that week/);
  assert.match(text, /Only read it, don't change anything/);
});

test("days are saved, cleared ones and old weeks dropped, odd data ignored", () => {
  const week = weekAhead("2026-12-30");
  const old = { "2026-12-29": { marks: ["busy" as const], note: "" } };
  const days = setDay(old, week, week[1], { marks: ["busy"], note: "" });
  assert.deepEqual(Object.keys(days), [week[1]]);
  assert.deepEqual(setDay(days, week, week[1], { marks: [], note: "" }), {});
  assert.equal(isMarked({ marks: [], note: "  " }), false);
  assert.deepEqual(reviveState(JSON.stringify({ ...EMPTY_STATE, days, calendar: true })).days, days);
  assert.equal(reviveState("{}").calendar, false);
  assert.deepEqual(reviveDays({ junk: 1, "2027-01-04": { marks: ["nope"], note: 3 }, "2027-01-05": null }), {});
});
