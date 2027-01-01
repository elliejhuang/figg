import type { CookIngredient } from "@/lib/cook/types";
import { syncPhoneTimer } from "./phone-app";

/** Where she was in a recipe, kept on this device for a few hours, so leaving voice mode loses nothing. */
export type CookMemory = { at: number; step: number; timerEnd: number | null; title: string; scale?: number; /** Ingredients she has crossed off. */ crossed?: string[]; ingredients: CookIngredient[] };

const KEEP_MS = 4 * 60 * 60 * 1000;
/** A finished timer can still ring for this long, however long ago it was set. */
const RING_MS = 30 * 60 * 1000;
/** Whether a timer has ended, and recently enough to still say so. */
export const stillRings = (timerEnd: number) => Date.now() >= timerEnd && Date.now() - timerEnd < RING_MS;
const key = (mealId: number) => `recipe-box:cook@1:${mealId}`;

export function loadCook(mealId: number): CookMemory | null {
  try {
    const m = JSON.parse(localStorage.getItem(key(mealId)) ?? "null") as CookMemory | null;
    if (!m || typeof m.at !== "number" || Date.now() > Math.max(m.at + KEEP_MS, (m.timerEnd ?? 0) + RING_MS) || !Array.isArray(m.ingredients)) return null;
    return m;
  } catch {
    return null;
  }
}

export function saveCook(mealId: number, m: Omit<CookMemory, "at">) {
  try {
    localStorage.setItem(key(mealId), JSON.stringify({ ...m, at: Date.now() }));
  } catch {
    /* Storage full or off: it just won't be remembered. */
  }
  syncPhoneTimer(mealId, m.timerEnd, m.title);
}

export type FinishedTimer = { mealId: number; title: string; end: number };

/** A timer that ran out in the last half hour and hasn't been dismissed, leaving out one meal if it shows its own. */
export function finishedTimer(except?: number): FinishedTimer | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const id = localStorage.key(i)?.match(/^recipe-box:cook@1:(\d+)$/)?.[1];
      if (id === undefined || Number(id) === except) continue;
      const m = loadCook(Number(id));
      if (m?.timerEnd && stillRings(m.timerEnd)) return { mealId: Number(id), title: m.title ?? "", end: m.timerEnd };
    }
  } catch {
    /* No storage, no timer. */
  }
  return null;
}

export function endTimer(mealId: number) {
  const m = loadCook(mealId);
  if (m) saveCook(mealId, { ...m, timerEnd: null });
}

/** The meal has been made: a timer that has gone off has done its job. One still running may be for something else in the oven. */
export function clearFinishedTimer(mealId: number) {
  const end = loadCook(mealId)?.timerEnd;
  if (end && Date.now() >= end) endTimer(mealId);
}

export function forgetCook(mealId: number) {
  try {
    localStorage.removeItem(key(mealId));
  } catch {
    /* Nothing to forget. */
  }
  syncPhoneTimer(mealId, null, "");
}
