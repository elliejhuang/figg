"use server";

import { revalidatePath } from "next/cache";
import { me } from "@/lib/auth/me";
import { parseWeek } from "./format";
import type { CookedMeal, NewDish, PlanPeriod, SavedTwin, Similar, Verdict } from "./types";
import { addMealAgain, findSimilarTo, findTwin, getCookedMeal, importWeek, judgeDish, judgeListed, logMade, markDone, markSkipped, mergeNew, putBackMeal, rateMealRow, removeMealCopy, restoreMeal, saveMealToWheel, saySkipped, splitVariant, swapMeal, undoMeal, unlogMade, unsplitVariant } from "./server";

export type ImportResult = { ok: true; weekId: number } | { ok: false; errors: string[] };

/** Parses again on the server: the preview's verdict is never trusted as-is. */
export async function importWeekAction(raw: string): Promise<ImportResult> {
  const parsed = parseWeek(raw);
  if (!parsed.ok) return parsed;
  // Outside the try, which would swallow being sent to sign in.
  await me();
  try {
    const weekId = await importWeek(parsed.week, raw);
    revalidatePath("/");
    revalidatePath("/groceries");
    return { ok: true, weekId };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [`Saving failed: ${message}`] };
  }
}

/** Reads only. Asked before a recipe is added by hand, from a link, from text or from a photo. */
export async function findSavedRecipe(title: string, sourceUrl: string | null): Promise<SavedTwin | null> {
  return findTwin(title, sourceUrl);
}

/** Reads only. Asked before a recipe is added, once it isn't one she has already. */
export async function findSimilarRecipe(dish: NewDish): Promise<Similar | null> {
  return findSimilarTo(dish);
}

export async function mergeIntoSaved(recipeId: number, dish: NewDish) {
  await mergeNew(recipeId, dish);
  revalidatePath("/");
  revalidatePath(`/recipes/${recipeId}`);
}

export async function deckDone(mealId: number) {
  await markDone(mealId);
  revalidatePath("/");
}

export async function deckSkip(mealId: number) {
  await markSkipped(mealId);
  revalidatePath("/");
}

/** Why she skipped it, or null to take that back. */
export async function deckWhy(mealId: number, reason: string | null) {
  await saySkipped(mealId, reason);
  revalidatePath("/");
}

export async function deckSwap(mealId: number, optionKey: string) {
  await swapMeal(mealId, optionKey);
  revalidatePath("/");
}

export async function deckUndo(mealId: number) {
  await undoMeal(mealId);
  revalidatePath("/");
}

export async function deckRestore(mealId: number, date: string) {
  await restoreMeal(mealId, date);
  revalidatePath("/");
}

export async function deckPutBack(mealId: number, place: { date: string; position: number; why?: string | null }) {
  await putBackMeal(mealId, place);
  revalidatePath("/");
}

export async function deckAgain(mealId: number, date: string) {
  const id = await addMealAgain(mealId, date);
  revalidatePath("/");
  return id;
}

export async function deckUnagain(copyId: number) {
  await removeMealCopy(copyId);
  revalidatePath("/");
}

/** Whether a meal's dish should be planned again. Hands back what was said before. */
export async function judgeMeal(mealId: number, verdict: Verdict | null): Promise<Verdict | null> {
  const was = await judgeDish(mealId, verdict);
  revalidatePath("/");
  return was;
}

/** The same, for a dish in the list of what Claude won't plan. */
export async function judgeDishListed(title: string, verdict: Verdict | null) {
  await judgeListed(String(title), verdict);
  revalidatePath("/");
}

/** "I made this" on a recipe. Hands back the meal, ready to rate. `date` is the phone's. */
export async function madeThis(recipeId: number, date: string, period: PlanPeriod): Promise<CookedMeal> {
  const meal = await getCookedMeal(await logMade(recipeId, date, period));
  if (!meal) throw new Error("That meal is gone.");
  revalidatePath("/");
  revalidatePath("/profile");
  return meal;
}

export async function unmadeThis(mealId: number) {
  await unlogMade(mealId);
  revalidatePath("/");
  revalidatePath("/profile");
}

/** Makes a variant its own recipe, and hands back its id. */
export async function splitOut(mealId: number) {
  const id = await splitVariant(mealId);
  revalidatePath("/");
  revalidatePath("/profile");
  return id;
}

export async function undoSplit(recipeId: number) {
  await unsplitVariant(recipeId);
  revalidatePath("/");
  revalidatePath("/profile");
}

export async function rateMeal(mealId: number, rating: number | null, note: string) {
  await rateMealRow(mealId, rating, note);
  revalidatePath("/");
  revalidatePath("/profile");
}

export async function saveToWheel(mealId: number) {
  await saveMealToWheel(mealId);
  revalidatePath("/");
  revalidatePath("/profile");
}
