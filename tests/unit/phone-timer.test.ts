/* eslint-disable @typescript-eslint/no-explicit-any -- a fake browser window */
/** The cooking timer's alarm in the iPhone app follows the one on the page (src/lib/voice/phone-app.ts, through cook-memory.ts). */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { clearFinishedTimer, endTimer, forgetCook, saveCook } from "../../src/lib/voice/cook-memory";
import { headsetMic, phoneRang, phoneWith, setHeadsetMic } from "../../src/lib/voice/phone-app";

const g = globalThis as any;
let calls: string[] = [];
let how = "alarm";
/** A new meal each time, since the page remembers what it told the app. */
let meal = 100;

beforeEach(() => {
  const store = new Map<string, string>();
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  calls = [];
  how = "alarm";
  meal++;
  g.window = { __myTableNative: {
    features: ["timer"],
    setTimer: async (key: string, at: number, title: string) => { calls.push(`set ${key} ${at} ${title}`); return how; },
    clearTimer: (key: string) => void calls.push(`clear ${key}`),
  } };
});
const at = (timerEnd: number | null, step = 0) => saveCook(meal, { step, timerEnd, title: "Pasta", ingredients: [] });
const settled = () => new Promise((r) => setTimeout(r));
/** As if the phone had been locked until `ms` after the timer ended. */
function later<T>(ms: number, run: () => T): T {
  const now = Date.now;
  const t = now() + ms;
  Date.now = () => t;
  try { return run(); } finally { Date.now = now; }
}

test("one alarm for one timer, however often her place is saved", () => {
  const end = Date.now() + 60_000;
  at(end);
  at(end, 1);
  at(end, 2);
  assert.deepEqual(calls, [`set ${meal} ${end} Pasta`]);
});

test("a new time replaces it; stopping, or finishing the recipe, clears it", () => {
  const end = Date.now() + 60_000;
  at(end);
  at(end + 5000);
  endTimer(meal);
  at(end + 9000);
  forgetCook(meal);
  assert.deepEqual(calls.map((c) => c.split(" ")[0]), ["set", "set", "clear", "set", "clear"]);
});

test("one that has gone off is never set again, and dismissing it stops the phone", () => {
  const end = Date.now() + 1000;
  at(end);
  later(5000, () => at(end, 3));
  assert.equal(calls.length, 1);
  later(5000, () => clearFinishedTimer(meal));
  assert.deepEqual(calls.at(-1), `clear ${meal}`);
});

test("after the phone's alarm the page doesn't ring again, but a muted notification doesn't count", async () => {
  const end = Date.now() + 1000;
  at(end);
  await settled();
  assert.equal(later(1200, () => phoneRang(meal, end)), false, "on screen, the page rings");
  assert.equal(later(60_000, () => phoneRang(meal, end)), true);
  assert.equal(later(60_000, () => phoneRang(meal, end + 1)), false, "a different timer");
  for (const other of ["notification", "denied"]) {
    how = other;
    meal++;
    at(end);
    await settled();
    assert.equal(later(60_000, () => phoneRang(meal, end)), false, other);
  }
});

test("Safari, and an app from before this, work as they did", () => {
  for (const w of [{}, { __myTableNative: {} }]) {
    g.window = w;
    assert.equal(phoneWith("timer"), null);
    meal++;
    at(Date.now() + 60_000);
    forgetCook(meal);
  }
  assert.deepEqual(calls, []);
});

test("the headphones' microphone is off until she turns it on", () => {
  assert.equal(headsetMic(), false);
  setHeadsetMic(true);
  assert.equal(headsetMic(), true);
  setHeadsetMic(false);
  assert.equal(headsetMic(), false);
});
