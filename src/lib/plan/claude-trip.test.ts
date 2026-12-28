import assert from "node:assert/strict";
import { test } from "node:test";
import { TRIP_KEY, awaitsReply, backFromTrip, endTrip, leaveOnTrip, pastedOnTrip, startTrip, stayOnTrip } from "./claude-trip";

const HOUR = 3_600_000;
function phone(saved: Record<string, string> = {}) {
  const m = new Map(Object.entries(saved));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

test("only leaving after a copy counts", () => {
  const s = phone();
  leaveOnTrip(s, 0);
  assert.equal(backFromTrip(s, 0), false);
  startTrip(s, 0);
  assert.equal(backFromTrip(s, 1), false);
  leaveOnTrip(s, 1);
  assert.equal(backFromTrip(s, 2), true);
});

test("copying again starts over, and ending it forgets it", () => {
  const s = phone();
  startTrip(s, 0);
  leaveOnTrip(s, 1);
  startTrip(s, 2);
  assert.equal(backFromTrip(s, 3), false);
  leaveOnTrip(s, 3);
  endTrip(s);
  assert.equal(backFromTrip(s, 4), false);
});

test("closing the sheet waits for the next time she's away", () => {
  const s = phone();
  startTrip(s, 0);
  leaveOnTrip(s, 1);
  stayOnTrip(s, 2);
  assert.equal(backFromTrip(s, 3), false);
  leaveOnTrip(s, 4);
  assert.equal(backFromTrip(s, 5), true);
  endTrip(s);
  stayOnTrip(s, 6);
  leaveOnTrip(s, 7);
  assert.equal(backFromTrip(s, 8), false);
});

test("three hours later it's over", () => {
  const s = phone();
  startTrip(s, 0);
  leaveOnTrip(s, 1);
  assert.equal(backFromTrip(s, 2.9 * HOUR), true);
  assert.equal(backFromTrip(s, 3 * HOUR), false);
});

test("the box waits a day, or until the week is added; a pasted reply only stops the sheet", () => {
  const s = phone();
  assert.equal(awaitsReply(s, 0), false);
  startTrip(s, 0);
  pastedOnTrip(s, 1);
  leaveOnTrip(s, 2);
  assert.equal(backFromTrip(s, 3), false);
  assert.equal(awaitsReply(s, 23.9 * HOUR), true);
  assert.equal(awaitsReply(s, 24 * HOUR), false);
  endTrip(s);
  assert.equal(awaitsReply(s, 3), false);
});

test("nonsense in storage, or none at all, is no trip", () => {
  for (const bad of ["{", "null", "7", '{"left":true}']) assert.equal(backFromTrip(phone({ [TRIP_KEY]: bad }), 0), false);
  const blocked = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => { throw new Error("no"); } };
  startTrip(blocked, 0);
  leaveOnTrip(blocked, 0);
  endTrip(blocked);
  assert.equal(backFromTrip(blocked, 0), false);
});
