import assert from "node:assert/strict";
import { test } from "node:test";
import { TRIP_KEY, backFromTrip, endTrip, leaveOnTrip, startTrip } from "./claude-trip";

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

test("a day later it's over", () => {
  const s = phone();
  startTrip(s, 0);
  leaveOnTrip(s, 1);
  assert.equal(backFromTrip(s, 23 * HOUR), true);
  assert.equal(backFromTrip(s, 24 * HOUR), false);
});

test("nonsense in storage, or none at all, is no trip", () => {
  for (const bad of ["{", "null", "7", '{"left":true}']) assert.equal(backFromTrip(phone({ [TRIP_KEY]: bad }), 0), false);
  const blocked = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => { throw new Error("no"); } };
  startTrip(blocked, 0);
  leaveOnTrip(blocked, 0);
  endTrip(blocked);
  assert.equal(backFromTrip(blocked, 0), false);
});
