"use server";

import { and, asc, desc, eq, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import { planMeals, recipes, weekNotes } from "@/db/schema";
import { PLAN_PERIODS, type PlanPeriod } from "./types";
import { me, mealOf } from "@/lib/auth/me";
import { getCurrentWeek, getOnWheel, getRotationRecipeIds, getVerdicts, isOnWheel, savedCookbook, changesOf } from "./server";
import { listRecipes } from "@/lib/queries";
import { WEEK_WORDS, type LastWeek, type WeekNote, type WeekWords } from "./checkin";
import type { SavedNumbers } from "./types";
import { changeLabel } from "./variant";
import { looksOf } from "./dish-looks";

const periodOf = (p: string) => ((PLAN_PERIODS as readonly string[]).includes(p) ? (p as PlanPeriod) : "dinner");

/** Every recipe's picture and plate, and the ones on the wheel. */
async function recipeBook() {
  const [all, saved] = await Promise.all([listRecipes(), getRotationRecipeIds()]);
  const looks = new Map(
    all.map((r) => [r.id, { photoUrl: r.coverPhotoUrl, imageUrl: r.imageUrl, plate: r.plate, crop: { x: r.photoFocusX, y: r.photoFocusY, zoom: r.photoZoom } }]),
  );
  const wheel = all.filter((r) => isOnWheel(r, saved)).map((r) => ({ recipeId: r.id, title: r.title, periods: r.mealPeriods, lastMade: r.lastCookedAt?.toISOString().slice(0, 10) ?? null, ...looks.get(r.id)! }));
  return { look: (id: number) => looks.get(id) ?? { photoUrl: null }, wheel, dishLooks: looksOf(all) };
}

/** Figg's own numbers for every saved dish, from the same recipe an imported plan would use. */
async function savedNumbers(): Promise<SavedNumbers[]> {
  return [...(await savedCookbook(await me())).values()].flatMap(({ title, servings, macros, known, slots, steps }) =>
    macros ? [{ title, servings, ...macros, known, slots, steps }] : [],
  );
}

/** Last week's check-in input: what she made on the newest imported week (rating, note, photo), what she skipped or swapped, and every recipe she has. */
export async function lastWeekAction(): Promise<LastWeek> {
  const week = await getCurrentWeek();
  const [{ look, wheel, dishLooks: looks }, saved, verdicts, owner] = await Promise.all([recipeBook(), savedNumbers(), getVerdicts(), me()]);
  const found = week
    ? await db
        .select({ meal: planMeals, recipe: recipes.title })
        .from(planMeals)
        .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
        .where(eq(planMeals.weekId, week.id))
        .orderBy(asc(planMeals.date), asc(planMeals.position), asc(planMeals.id))
    : [];
  const all = found.map(({ meal, recipe }) => ({ ...meal, dish: meal.leftoverOfKey ? recipe : meal.title }));
  const rows = all.filter((r) => r.status === "done");
  // Everything she has made or rated in any week: her history, and the ratings Claude hears about.
  const past = await db
    .select({ id: planMeals.id, title: planMeals.title, rating: planMeals.rating, date: planMeals.date, weekId: planMeals.weekId, period: planMeals.period, minutes: planMeals.minutes, note: planMeals.note, recipeId: planMeals.recipeId, leftoverOf: planMeals.leftoverOfKey, recipe: recipes.title })
    .from(planMeals)
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .where(and(mealOf(owner), or(eq(planMeals.status, "done"), isNotNull(planMeals.rating))));
  const skips = await db
    .select({ title: planMeals.title, date: planMeals.date, leftoverOf: planMeals.leftoverOfKey, recipe: recipes.title })
    .from(planMeals)
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .where(and(mealOf(owner), eq(planMeals.status, "skipped")));
  const skipped = skips.map((s) => ({ title: s.leftoverOf ? s.recipe : s.title, date: s.date }));
  const onWheel = await getOnWheel();
  const history = past.map(({ weekId, leftoverOf, recipe, ...r }) => ({ ...r, dish: leftoverOf ? recipe : r.title, period: periodOf(r.period), thisWeek: weekId === week?.id, inRotation: onWheel(r.recipeId), ...look(r.recipeId) }));
  const titleOf = new Map(all.map((r) => [r.id, r.title]));
  const missed = all
    .filter((r) => r.status === "skipped" || r.status === "swapped")
    .map((r) => ({ id: r.id, date: r.date, period: periodOf(r.period), title: r.title, dish: r.dish, swappedFor: r.status === "swapped" ? (titleOf.get(r.swappedTo ?? -1) ?? "something else") : null, recipeId: r.recipeId, ...look(r.recipeId) }));
  if (!week) return { made: [], missed: [], targets: "", history, skipped, wheel, saved, verdicts, looks };
  const t = week.targets;
  const targets = [t.calories && `${t.calories} calories`, t.protein_g && `${t.protein_g} g protein`, t.fat_g && `${t.fat_g} g fat`, t.fiber_g && `${t.fiber_g} g fiber`].filter(Boolean).join(", ");
  const made = rows.map((r) => ({
    id: r.id,
    date: r.date,
    period: periodOf(r.period),
    title: r.title,
    dish: r.dish,
    variant: changeLabel(changesOf(r)) || null,
    minutes: r.minutes,
    rating: r.rating,
    note: r.note,
    ...look(r.recipeId),
    recipeId: r.recipeId,
    inRotation: onWheel(r.recipeId),
  }));
  return { made, missed, targets, history, skipped, wheel, saved, verdicts, looks, weekOf: week.weekOf };
}

/** What she wrote in earlier weeks, newest first. */
export async function pastWeekNotes(): Promise<WeekNote[]> {
  const owner = await me();
  return db
    .select({ day: weekNotes.writtenOn, how: weekNotes.how, leftovers: weekNotes.leftovers, notes: weekNotes.notes })
    .from(weekNotes)
    .where(eq(weekNotes.ownerId, owner))
    .orderBy(desc(weekNotes.writtenOn));
}

/**
 * Keeps what she wrote. Copying twice in a day keeps the later words, and words that haven't changed since last time aren't
 * kept again. `day` is hers (YYYY-MM-DD), or null for words from before there was a history: those go under the day the
 * latest week was added, which is when she last sent them.
 */
export async function keepWeekNotes(words: WeekWords, day: string | null): Promise<void> {
  const owner = await me();
  const kept = Object.fromEntries(WEEK_WORDS.map(([key]) => [key, String(words[key] ?? "").trim().slice(0, 5000)])) as WeekWords;
  const same = (a: WeekWords) => WEEK_WORDS.every(([key]) => a[key] === kept[key]);
  if (same({ how: "", leftovers: "", notes: "" })) return;
  if (day !== null && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const [last] = await pastWeekNotes();
  if (last && (day === null || same(last))) return;
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const sent = (await getCurrentWeek())?.createdAt.toISOString().slice(0, 10) ?? yesterday;
  const writtenOn = day ?? (sent < yesterday ? sent : yesterday);
  await db
    .insert(weekNotes)
    .values({ ownerId: owner, writtenOn, ...kept })
    .onConflictDoUpdate({ target: [weekNotes.ownerId, weekNotes.writtenOn], set: kept });
}
