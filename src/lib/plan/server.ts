/**
 * The meal deck's database side: importing a week, reading the deck, and the
 * four things a card can do. Server-only; the actions in ./actions.ts wrap it.
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, like, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  cooks,
  dishVerdicts,
  groceryItems,
  groceryLists,
  ingredients,
  listMembers,
  lists,
  planMeals,
  photos,
  planWeeks,
  recipes,
  type PlanMealRow,
} from "@/db/schema";
import { parseIngredientLine, shortenAmount, splitAmount } from "@/lib/parse-ingredient";
import { portion, share } from "@/lib/portion";
import { dishKey } from "@/lib/dish-key";
import { choiceSlots, withUniqueNames, type DraftSlot } from "@/lib/slots";
import { isMealPeriod, type MealPeriod } from "@/lib/meal-periods";
import { asBookDish, usesUp, type PlanDish, type PlanWeek } from "./format";
import { MOST_ASKED, addedSteps, applyChanges, changeLabel, changesFrom, findSimilar, findVariant, foodKey, shortName, variantMacros, type BookDish, type Change, type VariantDish } from "./variant";
import { dedupeSwaps } from "@/components/deck/format";
import { stepsOf } from "@/lib/cook/server";
import { me, mealOf, recipesOf } from "@/lib/auth/me";
import { noMore, type NoMore } from "./checkin";
import { saidNow } from "./dish-say";
import { cautiousToday } from "@/lib/mcp/guard";
import { NO_REASONS, PLAN_PERIODS, slotPosition, type DishVerdict, type Verdict, type CookedMeal, type DeckData, type DeckIngredient, type DeckMeal, type LastNote, type MadeTime, type MealVariant, type NewDish, type PlanMacros, type PlanPeriod, type SavedTwin, type Similar, type SwapOption, type VariantLine, type WheelLook } from "./types";

export const ROTATION_LIST = "Rotation";

/* The recipe box has three meal tags; the plan has five periods. */
const RECIPE_PERIOD: Record<PlanPeriod, MealPeriod> = {
  breakfast: "breakfast",
  lunch: "main",
  dinner: "main",
  snack: "snack",
  dessert: "snack",
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** A plan dish becomes an ordinary recipe; ingredient swaps become slot options. */
async function insertRecipe(tx: Tx, ownerId: number, dish: PlanDish, period: PlanPeriod): Promise<number> {
  const [row] = await tx
    .insert(recipes)
    .values({
      ownerId,
      title: dish.title.trim(),
      servings: Math.max(1, Math.round(dish.servings)),
      cookMinutes: dish.minutes ? Math.round(dish.minutes) : null,
      method: dish.steps.map((s) => s.trim()).filter(Boolean).join("\n") || null,
      tags: ["meal plan"],
      mealPeriods: [RECIPE_PERIOD[period]],
      calories: dish.macros.calories,
      proteinG: dish.macros.protein_g,
      carbsG: dish.macros.carbs_g ?? null,
      fatG: dish.macros.fat_g,
      fiberG: dish.macros.fiber_g ?? null,
      nutritionSource: "imported",
    })
    .returning({ id: recipes.id });

  const nameOf = (line: string) => parseIngredientLine(line).name || line;
  const slots: DraftSlot[] = dish.ingredients.map((ing) => ({
    name: nameOf(ing.item),
    options: [
      { line: ing.item, selected: true },
      ...ing.swaps.map((line) => ({ line, selected: false })),
    ],
  }));
  const rows = withUniqueNames(slots, nameOf).flatMap((slot) =>
    slot.options.map((option) => ({ slot: slot.name, ...option })),
  );
  if (rows.length) {
    await tx.insert(ingredients).values(
      rows.map(({ slot, line, selected }, position) => {
        const parsed = parseIngredientLine(line);
        return {
          recipeId: row.id,
          position,
          raw: parsed.raw,
          quantity: parsed.quantity,
          unit: parsed.unit,
          name: parsed.name,
          note: parsed.note,
          slot,
          selected,
        };
      }),
    );
  }
  return row.id;
}

/** What the Recipes page shows: a recipe from a plan joins the rest only once it's saved to the Rotation list. */
export const isOnWheel = (r: { id: number; tags: string[]; mealPeriods: string[] }, saved: Set<number>) =>
  r.mealPeriods.length > 0 && (!r.tags.includes("meal plan") || saved.has(r.id));

/**
 * The recipe on the wheel that is this dish: itself, or another with its name. By name too, because until
 * Dec 26 every imported plan made new recipes, so one dish can have many ids. Null when it isn't on the wheel.
 */
async function getWheelRecipe(): Promise<(recipeId: number) => number | null> {
  if (process.env.OFFLINE_DB === "1") return () => null;
  const owner = await me();
  const [saved, all] = await Promise.all([
    getRotationRecipeIds(),
    db.select({ id: recipes.id, title: recipes.title, tags: recipes.tags, mealPeriods: recipes.mealPeriods }).from(recipes).where(eq(recipes.ownerId, owner)),
  ]);
  const shown = all.filter((r) => isOnWheel(r, saved));
  const ids = new Set(shown.map((r) => r.id));
  const byName = new Map<string, number>();
  for (const r of shown) if (!byName.has(dishKey(r.title))) byName.set(dishKey(r.title), r.id);
  const titleOf = new Map(all.map((r) => [r.id, r.title]));
  return (recipeId: number) => (saved.has(recipeId) || ids.has(recipeId) ? recipeId : (byName.get(dishKey(titleOf.get(recipeId) ?? "")) ?? null));
}

/** Whether a dish is on the wheel already. */
export async function getOnWheel(): Promise<(recipeId: number) => boolean> {
  const wheelRecipe = await getWheelRecipe();
  return (recipeId) => wheelRecipe(recipeId) !== null;
}

/** What she said outright about her dishes. */
export async function getVerdicts(): Promise<DishVerdict[]> {
  const today = cautiousToday();
  const rows = await db
    .select()
    .from(dishVerdicts)
    .where(eq(dishVerdicts.ownerId, await me()))
    .orderBy(desc(dishVerdicts.updatedAt), asc(dishVerdicts.dishKey));
  return rows.flatMap((r) => {
    const said = saidNow(r, today);
    return said ? [{ key: r.dishKey, title: r.title, ...said }] : [];
  });
}

/** Every meal she has given stars, by the dish it was. */
async function ratedMeals(owner: number) {
  const rated = await db
    .select({ title: planMeals.title, leftoverOf: planMeals.leftoverOfKey, recipe: recipes.title, rating: planMeals.rating, date: planMeals.date })
    .from(planMeals)
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .where(and(mealOf(owner), isNotNull(planMeals.rating)));
  return rated.map((r) => ({ title: r.leftoverOf ? r.recipe : r.title, rating: r.rating!, date: r.date, thisWeek: false }));
}

/** The Menu blacklist: every dish Claude is told not to plan, by what she said or by its stars. */
export async function listNoMore(): Promise<NoMore[]> {
  if (process.env.OFFLINE_DB === "1") return [];
  const [verdicts, rated] = await Promise.all([getVerdicts(), me().then(ratedMeals)]);
  return noMore(rated, verdicts);
}

/** Whether a dish, by name, is one she doesn't want again. */
async function getNoMore(): Promise<(title: string) => boolean> {
  const no = new Set((await listNoMore()).map((d) => d.key));
  return (title) => no.has(dishKey(title));
}

/**
 * Writes. Whether the dish of this meal should be planned again; null leaves it to its stars. Hands back what was said before.
 * Leftovers count as the dish they're from.
 */
export async function judgeDish(mealId: number, next: Verdict | null): Promise<Verdict | null> {
  const owner = await me();
  const [row] = await db
    .select({ title: planMeals.title, leftoverOf: planMeals.leftoverOfKey, recipe: recipes.title })
    .from(planMeals)
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .where(and(eq(planMeals.id, mealId), mealOf(owner)));
  if (!row) throw new Error("That meal isn't in the plan anymore.");
  return judgeTitle(owner, row.leftoverOf ? row.recipe : row.title, next);
}

/** Writes. The same by the dish's name, for the list of what not to plan: a dish can be on it after its meals are gone. */
export async function judgeListed(title: string, next: Verdict | null): Promise<void> {
  const name = title.trim().slice(0, 200);
  if (!name) throw new Error("That dish has no name.");
  await judgeTitle(await me(), name, next);
}

async function judgeTitle(owner: number, title: string, next: Verdict | null): Promise<Verdict | null> {
  // The message after a skip doesn't know her stars, and 1 or 2 of them would delete the dish once its mute is over.
  const low = !!next?.until && next.then !== "again" && noMore(await ratedMeals(owner)).some((d) => d.key === dishKey(title));
  const mine = and(eq(dishVerdicts.ownerId, owner), eq(dishVerdicts.dishKey, dishKey(title)));
  return db.transaction(async (tx) => {
    const [was] = await tx.select({ verdict: dishVerdicts.verdict, reasons: dishVerdicts.reasons, note: dishVerdicts.note, until: dishVerdicts.until }).from(dishVerdicts).where(mine);
    if (!next) await tx.delete(dishVerdicts).where(mine);
    else {
      if (next.verdict !== "again" && next.verdict !== "no") throw new Error("Unknown answer.");
      if (next.until && (next.verdict !== "no" || !/^\d{4}-\d{2}-\d{2}$/.test(next.until))) throw new Error("That isn't a day to come back on.");
      const set = {
        title,
        // A mute keeps the heart she gave it, wherever she muted it from.
        verdict: next.until && (next.then === "again" || was?.verdict === "again" || low) ? ("again" as const) : next.verdict,
        reasons: NO_REASONS.filter((r) => next.reasons.includes(r)),
        note: String(next.note ?? "").trim().slice(0, 500),
        until: next.until || null,
        updatedAt: new Date(),
      };
      await tx.insert(dishVerdicts).values({ ownerId: owner, dishKey: dishKey(title), ...set }).onConflictDoUpdate({ target: [dishVerdicts.ownerId, dishVerdicts.dishKey], set });
    }
    return was ? saidNow(was, cautiousToday()) : null;
  });
}

/** Her newest note on each dish, by name, because older plans left one dish with several recipes. */
async function getLastNotes(): Promise<(title: string) => LastNote | null> {
  const rows = await db
    .select({ title: planMeals.title, text: planMeals.note, date: planMeals.date })
    .from(planMeals)
    .where(and(mealOf(await me()), eq(planMeals.status, "done"), isNotNull(planMeals.note)))
    .orderBy(desc(planMeals.date), desc(planMeals.id));
  const newest = new Map<string, LastNote>();
  for (const { title, text, date } of rows) if (text && !newest.has(dishKey(title))) newest.set(dishKey(title), { text, date });
  return (title) => newest.get(dishKey(title)) ?? null;
}

export async function getLastNote(title: string): Promise<LastNote | null> {
  if (process.env.OFFLINE_DB === "1") return null;
  return (await getLastNotes())(title);
}

/** Every time she has made something, newest first. The same dish made twice is two meals. */
export async function getMadeMeals(): Promise<MadeTime[]> {
  if (process.env.OFFLINE_DB === "1") return [];
  const made = and(mealOf(await me()), eq(planMeals.status, "done"));
  const [rows, shots, onWheel] = await Promise.all([
    db
      .select({ meal: planMeals, imageUrl: recipes.imageUrl, plate: recipes.plate, x: recipes.photoFocusX, y: recipes.photoFocusY, zoom: recipes.photoZoom })
      .from(planMeals)
      .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
      .where(made)
      .orderBy(desc(planMeals.date), desc(planMeals.position), desc(planMeals.id)),
    db
      .select({ id: photos.id, recipeId: photos.recipeId, mealId: photos.planMealId, url: photos.url })
      .from(photos)
      .where(inArray(photos.recipeId, db.select({ id: planMeals.recipeId }).from(planMeals).where(made)))
      .orderBy(desc(photos.isCover), asc(photos.position), asc(photos.id)),
    getOnWheel(),
  ]);
  const cover = new Map<number, string>();
  const own = new Map<number, string>();
  for (const s of shots) if (!cover.has(s.recipeId)) cover.set(s.recipeId, s.url);
  // A photo changed later is added after the first one, so the last one wins.
  for (const s of [...shots].sort((a, b) => a.id - b.id)) if (s.mealId !== null) own.set(s.mealId, s.url);
  return rows.map(({ meal, imageUrl, plate, x, y, zoom }) => {
    const main = cover.get(meal.recipeId) ?? imageUrl;
    const photoUrl = own.get(meal.id) ?? null;
    return {
      mealId: meal.id,
      recipeId: meal.recipeId,
      title: meal.title,
      date: meal.date,
      rating: meal.rating,
      note: meal.note,
      inRotation: onWheel(meal.recipeId),
      period: meal.period as PlanPeriod,
      photoUrl,
      imageUrl: main,
      plate,
      // Where the photo's circle sits was set on the recipe's main photo and means nothing on another.
      crop: photoUrl && photoUrl !== main ? null : { x, y, zoom },
    };
  });
}

/** The saved recipe a dish goes by. `macros` are the recipe's own, or null when it has none or the plan just made it. */
type SavedDish = { id: number; title: string; shown?: boolean; servings?: number; /** Times made. */ made?: number; macros: ReturnType<typeof macroColumns> | null };

/**
 * Every saved recipe by dish, one each. This is the only place that decides whether a recipe is a repeat. Where old plans
 * left several copies it takes the one she'd know: on the wheel, else her own, else made most, else with a photo, else the newest.
 */
export async function savedDishes(owner: number, q: Tx | typeof db = db): Promise<Map<string, SavedDish>> {
  const has = <T>(rows: { id: T }[]) => new Set(rows.map((r) => r.id));
  const all = await q
    .select({ id: recipes.id, title: recipes.title, servings: recipes.servings, tags: recipes.tags, mealPeriods: recipes.mealPeriods, calories: recipes.calories, proteinG: recipes.proteinG, carbsG: recipes.carbsG, fatG: recipes.fatG, fiberG: recipes.fiberG })
    .from(recipes)
    .where(eq(recipes.ownerId, owner));
  const wheel = has(await q.select({ id: listMembers.recipeId }).from(listMembers).innerJoin(lists, eq(listMembers.listId, lists.id)).where(and(eq(lists.ownerId, owner), eq(lists.name, ROTATION_LIST))));
  const pictured = has(await q.selectDistinct({ id: photos.recipeId }).from(photos).where(inArray(photos.recipeId, recipesOf(owner))));
  const made = new Map((await q.select({ id: cooks.recipeId, n: sql<number>`count(*)::int` }).from(cooks).where(inArray(cooks.recipeId, recipesOf(owner))).groupBy(cooks.recipeId)).map((r) => [r.id, r.n]));

  const own = (r: (typeof all)[number]) => r.mealPeriods.length > 0 && !r.tags.includes("meal plan");
  const rank = (r: (typeof all)[number]) => [wheel.has(r.id) ? 1 : 0, own(r) ? 1 : 0, made.get(r.id) ?? 0, pictured.has(r.id) ? 1 : 0, r.id];
  const better = (a: number[], b: number[]) => {
    const i = a.findIndex((n, k) => n !== b[k]);
    return i >= 0 && a[i] > b[i];
  };
  const best = new Map<string, (typeof all)[number]>();
  for (const r of all) {
    const now = best.get(dishKey(r.title));
    if (!now || better(rank(r), rank(now))) best.set(dishKey(r.title), r);
  }
  return new Map(
    [...best].map(([key, r]) => {
      const { id, title, servings, calories, proteinG, carbsG, fatG, fiberG } = r;
      return [key, { id, title, servings, made: made.get(id) ?? 0, shown: wheel.has(id) || own(r), macros: calories == null ? null : { calories, proteinG: proteinG ?? 0, carbsG, fatG: fatG ?? 0, fiberG } }];
    }),
  );
}

/** The same, with what's in each one and how it's made, which is what a variant is told by. */
export async function savedCookbook(owner: number, q: Tx | typeof db = db): Promise<Map<string, SavedDish & BookDish>> {
  const saved = await savedDishes(owner, q);
  const ids = [...saved.values()].map((d) => d.id);
  if (!ids.length) return new Map();
  const methods = new Map((await q.select({ id: recipes.id, method: recipes.method }).from(recipes).where(inArray(recipes.id, ids))).map((r) => [r.id, r.method]));
  const lines = await q
    .select({ recipeId: ingredients.recipeId, slot: ingredients.slot, name: ingredients.name, raw: ingredients.raw, selected: ingredients.selected })
    .from(ingredients)
    .where(inArray(ingredients.recipeId, ids))
    .orderBy(asc(ingredients.position), asc(ingredients.id));
  const byRecipe = new Map<number, typeof lines>();
  for (const l of lines) byRecipe.set(l.recipeId, [...(byRecipe.get(l.recipeId) ?? []), l]);
  return new Map(
    [...saved].map(([key, d]) => [
      key,
      {
        ...d,
        servings: d.servings ?? 1,
        known: !!d.shown || !!d.made,
        slots: choiceSlots(byRecipe.get(d.id) ?? []).map((s) => ({ options: s.options.map((o) => ({ line: o.raw, selected: o.selected })) })),
        steps: stepsOf(methods.get(d.id) ?? null),
      },
    ]),
  );
}

/** Keeps what a variant swaps in as one of the recipe's own swaps, not chosen, so it's there to pick on any day. Marks the ones it put there. */
async function keepSwaps(tx: Tx, recipeId: number, changes: Change[]): Promise<Change[]> {
  const marked = [...changes];
  for (const [i, c] of changes.entries()) {
    if (c.kind !== "swap") continue;
    const rows = await tx.select().from(ingredients).where(eq(ingredients.recipeId, recipeId)).orderBy(asc(ingredients.position), asc(ingredients.id));
    const old = rows.find((r) => r.raw === c.out) ?? rows.find((r) => foodKey(r.raw) === foodKey(c.out));
    if (!old) continue;
    let slot = old.slot?.trim();
    if (slot && rows.some((r) => r.slot?.trim() === slot && foodKey(r.raw) === foodKey(c.line))) continue;
    if (!slot) {
      // As addSwap does: without a slot of its own it would share one with any other line of the same food.
      const base = old.name || old.raw;
      const taken = new Set(rows.filter((r) => r.id !== old.id).map((r) => (r.slot?.trim() || r.name || r.raw).toLowerCase()));
      slot = base;
      for (let n = 2; taken.has(slot.toLowerCase()); n++) slot = `${base} (${n})`;
      await tx.update(ingredients).set({ slot }).where(eq(ingredients.id, old.id));
    }
    await tx.insert(ingredients).values({ recipeId, position: Math.max(...rows.map((r) => r.position)) + 1, ...parseIngredientLine(c.line), slot, selected: false });
    marked[i] = { ...c, kept: true };
  }
  return marked;
}

/** The recipe on the Recipes page that one about to be added repeats: the same dish, or read from the same link. */
export async function findTwin(title: string, sourceUrl: string | null): Promise<SavedTwin | null> {
  if (process.env.OFFLINE_DB === "1") return null;
  const dish = title.trim() ? (await savedDishes(await me())).get(dishKey(title)) : undefined;
  let id = dish?.shown ? dish.id : undefined;
  if (id === undefined && sourceUrl?.trim()) {
    const [same] = await db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.ownerId, await me()), eq(recipes.sourceUrl, sourceUrl.trim()))).orderBy(desc(recipes.id)).limit(1);
    id = same?.id;
  }
  return id === undefined ? null : twinOf(id);
}

async function twinOf(id: number): Promise<SavedTwin | null> {
  const [r] = await db.select().from(recipes).where(eq(recipes.id, id));
  if (!r) return null;
  const [photo] = await db.select({ url: photos.url }).from(photos).where(eq(photos.recipeId, id)).orderBy(desc(photos.isCover), asc(photos.position)).limit(1);
  return { id, title: r.title, plate: r.plate, photoUrl: photo?.url ?? r.imageUrl, crop: { x: r.photoFocusX, y: r.photoFocusY, zoom: r.photoZoom } };
}

const asDish = (d: NewDish): VariantDish => ({
  title: d.title,
  servings: Math.max(1, d.servings),
  ingredients: d.slots.flatMap(({ options }) => {
    const swaps = options.filter((o) => !o.selected).map((o) => o.line);
    return options.filter((o) => o.selected && o.line.trim()).map((o, i) => ({ item: o.line, swaps: i ? [] : swaps }));
  }),
  steps: stepsOf(d.method),
  macros: { calories: 0, protein_g: 0, fat_g: 0 },
});

/** A recipe she has that the one being added is close to, with what merging would change. Reads only. */
export async function findSimilarTo(d: NewDish): Promise<Similar | null> {
  if (process.env.OFFLINE_DB === "1" || !d.title.trim()) return null;
  const found = findSimilar(asDish(d), [...(await savedCookbook(await me())).values()].filter((r) => r.shown));
  const saved = found && (await twinOf(found.of.id));
  if (!saved) return null;
  return {
    saved,
    swaps: found.changes.flatMap((c) => (c.kind === "swap" ? [{ out: shortName(c.out), line: shortName(c.line) }] : [])),
    sides: found.changes.flatMap((c) => (c.kind === "add" ? [shortName(c.line)] : [])),
  };
}

/**
 * Puts the recipe being added into one she has, instead of beside it. What it swaps becomes one of the recipe's own swaps, and
 * what it adds a side: both there to pick, neither chosen, so the recipe is as it was.
 */
export async function mergeNew(recipeId: number, d: NewDish): Promise<void> {
  const owner = await me();
  await db.transaction(async (tx) => {
    const [r] = await tx.select().from(recipes).where(and(eq(recipes.id, recipeId), eq(recipes.ownerId, owner)));
    if (!r) throw new Error("That recipe isn't here anymore.");
    const mine = () => tx.select().from(ingredients).where(eq(ingredients.recipeId, recipeId)).orderBy(asc(ingredients.position), asc(ingredients.id));
    const slots = choiceSlots(await mine()).map((s) => ({ options: s.options.map((o) => ({ line: o.raw, selected: o.selected })) }));
    const changes = changesFrom({ title: r.title, servings: r.servings, slots, steps: stepsOf(r.method) }, asDish(d), MOST_ASKED) ?? [];
    await keepSwaps(tx, recipeId, changes);
    for (const c of changes) {
      if (c.kind !== "add") continue;
      const rows = await mine();
      if (rows.some((x) => foodKey(x.raw) === foodKey(c.line))) continue;
      const line = parseIngredientLine(c.line);
      const base = line.name || line.raw;
      const taken = new Set(rows.map((x) => (x.slot?.trim() || x.name || x.raw).toLowerCase()));
      let slot = base;
      for (let n = 2; taken.has(slot.toLowerCase()); n++) slot = `${base} (${n})`;
      await tx.insert(ingredients).values({ recipeId, position: Math.max(-1, ...rows.map((x) => x.position)) + 1, ...line, slot, selected: false });
    }
    await tx
      .update(recipes)
      .set({ mealPeriods: [...new Set([...r.mealPeriods, ...d.mealPeriods.filter(isMealPeriod)])], method: r.method?.trim() ? r.method : d.method?.trim() || null, sourceUrl: r.sourceUrl ?? (d.sourceUrl?.trim() || null), updatedAt: new Date() })
      .where(eq(recipes.id, recipeId));
  });
}

function macroColumns(m: PlanDish["macros"]) {
  return {
    calories: m.calories,
    proteinG: m.protein_g,
    carbsG: m.carbs_g ?? null,
    fatG: m.fat_g,
    fiberG: m.fiber_g ?? null,
  };
}

const groceryName = (g: PlanWeek["groceries"][number]) => (g.amount ? `${g.item}, ${g.amount}` : g.item);

/** Saves a parsed week. Everything goes in one transaction: a half-imported week is worse than none. */
export async function importWeek(week: PlanWeek, raw: string): Promise<number> {
  // Ellie, Dec 26: a repeat "shouldn't count as a new thing". The same reply pasted twice is the plan she already has.
  const now = await getCurrentWeek();
  if (now?.raw === raw) return now.id;
  const owner = await me();

  return db.transaction(async (tx) => {
    let groceryListId: number | null = null;
    if (week.groceries.length) {
      // A new week's list replaces the old one: drop every list an earlier
      // import made. Lists she made herself are never linked, so they stay.
      const old = await tx
        .select({ id: planWeeks.groceryListId })
        .from(planWeeks)
        .where(and(eq(planWeeks.ownerId, owner), isNotNull(planWeeks.groceryListId)));
      const oldIds = old.map((o) => o.id).filter((id): id is number => id !== null);
      // Feedback r8: what she typed in herself moves to the new list, unless she has ticked it off. It has no aisle.
      const own = oldIds.length
        ? await tx
            .select({ id: groceryItems.id })
            .from(groceryItems)
            .where(and(inArray(groceryItems.listId, oldIds), isNull(groceryItems.detail), eq(groceryItems.checked, false)))
            .orderBy(asc(groceryItems.position), asc(groceryItems.id))
        : [];

      const [list] = await tx
        .insert(groceryLists)
        .values({ ownerId: owner, name: `Week of ${week.week_of}`, isAuto: false, position: -1 })
        .returning({ id: groceryLists.id });
      groceryListId = list.id;
      for (const [i, item] of own.entries()) {
        await tx.update(groceryItems).set({ listId: list.id, position: week.groceries.length + i }).where(eq(groceryItems.id, item.id));
      }
      // Items go with their list, so hers had to move first.
      if (oldIds.length) await tx.delete(groceryLists).where(inArray(groceryLists.id, oldIds));
      await tx.insert(groceryItems).values(
        week.groceries.map((g, position) => ({
          listId: list.id,
          name: groceryName(g),
          position,
          // Never blank: no aisle is how her own items are told apart.
          detail: g.aisle.trim() || "Other",
          isManual: true,
        })),
      );
    }

    const [w] = await tx
      .insert(planWeeks)
      .values({ ownerId: owner, weekOf: week.week_of, targets: week.targets, notes: week.notes ?? null, raw, groceryListId })
      .returning({ id: planWeeks.id });

    const keys = new Set(week.meals.map((m) => m.id));
    const isLeftover = (m: PlanWeek["meals"][number]) => !!m.leftover_of && keys.has(m.leftover_of);
    type Card = { dish: SavedDish; variant: MealVariant | null; macros: ReturnType<typeof macroColumns> | null };
    const recipeByKey = new Map<string, Card>();
    const dishes = await savedCookbook(owner, tx);
    // Ellie, Dec 26: "I want the old recipe card to show up and not a new one." A dish she has already, from any week or
    // earlier in this one, is that recipe, with its own amounts, steps, photo and calories. Only a new dish makes a recipe.
    // Ellie, Dec 30: with one or two things added or swapped it's that recipe too, and the day says what's different.
    const cardFor = async (dish: PlanDish, period: PlanPeriod): Promise<Card> => {
      const key = dishKey(dish.title);
      const same = dishes.get(key);
      if (same) return { dish: same, variant: null, macros: same.macros };
      const found = findVariant(dish, dishes);
      if (found) {
        const { of } = found;
        if (!found.changes.length) return { dish: of, variant: null, macros: of.macros };
        const changes = await keepSwaps(tx, of.id, found.changes);
        const { title, servings, minutes, ingredients, steps, macros } = dish;
        return { dish: of, variant: { changes, dish: { title, servings, minutes, ingredients, steps, macros } }, macros: variantMacros(of, changes, dish) };
      }
      const made = { ...asBookDish(dish), id: await insertRecipe(tx, owner, dish, period) };
      dishes.set(key, made);
      return { dish: made, variant: null, macros: null };
    };

    // Cooked meals first, then leftovers, so a leftover can reuse the recipe
    // of the night it was cooked. Positions keep Claude's order either way.
    for (const meal of [...week.meals.filter((m) => !isLeftover(m)), ...week.meals.filter(isLeftover)]) {
      {
        const cookedAs = meal.leftover_of ? recipeByKey.get(meal.leftover_of) : undefined;
        const card = cookedAs ?? (await cardFor(meal, meal.period));
        recipeByKey.set(meal.id, card);

        const position = week.meals.indexOf(meal);
        const [row] = await tx
          .insert(planMeals)
          .values({
            weekId: w.id,
            recipeId: card.dish.id,
            variant: card.variant,
            planKey: meal.id,
            date: meal.date,
            period: meal.period,
            position,
            // "Leftover chili" keeps its name; a repeat goes by the name on its card.
            title: cookedAs ? meal.title : card.dish.title,
            servings: meal.servings,
            minutes: meal.minutes ? Math.round(meal.minutes) : null,
            leftoverOfKey: meal.leftover_of ?? null,
            ...(card.macros ?? macroColumns(meal.macros)),
          })
          .returning({ id: planMeals.id });

        for (const [i, alt] of meal.alternates.entries()) {
          const altCard = await cardFor(alt, meal.period);
          await tx.insert(planMeals).values({
            weekId: w.id,
            recipeId: altCard.dish.id,
            variant: altCard.variant,
            planKey: `${meal.id}~alt${i + 1}`,
            date: meal.date,
            period: meal.period,
            position,
            title: altCard.dish.title,
            servings: alt.servings,
            minutes: alt.minutes ? Math.round(alt.minutes) : null,
            status: "alternate",
            alternateOf: row.id,
            ...(altCard.macros ?? macroColumns(alt.macros)),
          });
        }
      }
    }
    return w.id;
  });
}

/* ------------------------------------------------------------------ deck --- */

/** A meal's changes to its recipe. None once it was split out. */
export const changesOf = (meal: Pick<PlanMealRow, "variant">): Change[] => (meal.variant && !meal.variant.split ? meal.variant.changes : []);
const labelOf = (meal: Pick<PlanMealRow, "variant">) => changeLabel(changesOf(meal)) || null;

function macrosOf(row: Pick<PlanMealRow, "calories" | "proteinG" | "fatG" | "fiberG" | "carbsG">): PlanMacros {
  return {
    calories: row.calories ?? 0,
    proteinG: row.proteinG ?? 0,
    fatG: row.fatG ?? 0,
    fiberG: row.fiberG ?? 0,
    carbsG: row.carbsG ?? null,
  };
}

export async function getCurrentWeek() {
  // `npm run dev:offline` has no database: no week, so home shows the wheel.
  if (process.env.OFFLINE_DB === "1") return null;
  const [week] = await db.select().from(planWeeks).where(and(eq(planWeeks.ownerId, await me()), eq(planWeeks.isLog, false))).orderBy(desc(planWeeks.id)).limit(1);
  return week ?? null;
}

/** What she'd cook now, by the same rule as Plan's voice button: the next meal from `today` on, else whatever is left. */
export async function nextMealId(today: string): Promise<number | null> {
  const week = await getCurrentWeek();
  if (!week) return null;
  const queue = await db
    .select({ id: planMeals.id, date: planMeals.date })
    .from(planMeals)
    .where(and(eq(planMeals.weekId, week.id), eq(planMeals.status, "queued")))
    .orderBy(asc(planMeals.date), asc(planMeals.position), asc(planMeals.id));
  return (queue.find((m) => m.date >= today) ?? queue[0])?.id ?? null;
}

/** The list Claude filled last. A week that came without groceries leaves the one before in use, as the import note says. */
export async function getWeekListId(): Promise<number | null> {
  if (process.env.OFFLINE_DB === "1") return null;
  const [week] = await db.select({ id: planWeeks.groceryListId }).from(planWeeks).where(and(eq(planWeeks.ownerId, await me()), isNotNull(planWeeks.groceryListId))).orderBy(desc(planWeeks.id)).limit(1);
  return week?.id ?? null;
}

/** Feedback r5: what the swap sheet says about a meal from this week that isn't waiting on a day. */
const WHEN: Record<string, string> = { skipped: "Skipped", swapped: "Swapped out", done: "Made already" };

/** The newest week as the deck sees it, or null if nothing has been imported. */
export async function getDeckData(): Promise<DeckData | null> {
  const week = await getCurrentWeek();
  if (!week) return null;

  const rows = await db
    .select({ meal: planMeals, title: recipes.title, makes: recipes.servings, imageUrl: recipes.imageUrl, method: recipes.method, notes: recipes.notes, plate: recipes.plate, crop: { x: recipes.photoFocusX, y: recipes.photoFocusY, zoom: recipes.photoZoom } })
    .from(planMeals)
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .where(eq(planMeals.weekId, week.id))
    .orderBy(asc(planMeals.date), asc(planMeals.position), asc(planMeals.id));

  const byKey = new Map(rows.map((r) => [r.meal.planKey, r.meal]));
  const rotation = await db
    .select({ id: recipes.id, title: recipes.title, makes: recipes.servings, imageUrl: recipes.imageUrl, calories: recipes.calories, proteinG: recipes.proteinG, fatG: recipes.fatG, fiberG: recipes.fiberG, carbsG: recipes.carbsG, cookMinutes: recipes.cookMinutes, mealPeriods: recipes.mealPeriods, method: recipes.method })
    .from(listMembers)
    .innerJoin(lists, eq(listMembers.listId, lists.id))
    .innerJoin(recipes, eq(listMembers.recipeId, recipes.id))
    .where(and(eq(lists.ownerId, await me()), eq(lists.name, ROTATION_LIST)));

  const [wheelRecipe, lastNote] = [await getWheelRecipe(), await getLastNotes()];
  const onWheel = (recipeId: number) => wheelRecipe(recipeId) !== null;
  const queued = rows.filter((r) => r.meal.status === "queued");
  // What she doesn't want again isn't offered in place of something else.
  const unwanted = await getNoMore();
  const planned = new Set(queued.map((r) => dishKey(r.meal.title)));
  // Feedback r5: skipped meals she can still make. One already swapped into another slot (its copy's key ends
  // "~week<id>") is back in the plan, so it isn't listed twice.
  const skipped = rows.filter(
    (r) =>
      // A swapped-out copy says nothing new: the meal it was copied from is listed again.
      (r.meal.status === "skipped" || (r.meal.status === "swapped" && !/~week\d+$/.test(r.meal.planKey))) &&
      !rows.some((c) => c.meal.planKey.endsWith(`~week${r.meal.id}`) && c.meal.status !== "swapped"),
  );

  // Feedback r8: the log also lists what she made.
  const made = rows.filter((r) => r.meal.status === "done");
  // Ellie, Dec 25: "the meals that I made ... I just want to see all of them": every week before this one too, and since
  // Dec 26 what was skipped then. What was swapped out is left behind with its week.
  const earlier = await db
    .select({ meal: planMeals, imageUrl: recipes.imageUrl, plate: recipes.plate, crop: { x: recipes.photoFocusX, y: recipes.photoFocusY, zoom: recipes.photoZoom } })
    .from(planMeals)
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .where(and(mealOf(week.ownerId), ne(planMeals.weekId, week.id), inArray(planMeals.status, ["done", "skipped"])))
    .orderBy(desc(planMeals.date), desc(planMeals.position), desc(planMeals.id));

  // Everything a card or a swap can show, not just the meals waiting.
  const recipeIds = [...new Set([...rows.map((r) => r.meal.recipeId), ...rotation.map((r) => r.id)])];
  // Her own uploads live in `photos`, not on the recipe: cover first, else an imported picture.
  const shots = recipeIds.length
    ? await db.select({ recipeId: photos.recipeId, url: photos.url }).from(photos).where(inArray(photos.recipeId, recipeIds)).orderBy(desc(photos.isCover), asc(photos.position))
    : [];
  const earlierIds = [...new Set(earlier.map((r) => r.meal.recipeId))].filter((id) => !recipeIds.includes(id));
  const earlierShots = earlierIds.length
    ? await db.select({ recipeId: photos.recipeId, url: photos.url }).from(photos).where(inArray(photos.recipeId, earlierIds)).orderBy(desc(photos.isCover), asc(photos.position))
    : [];
  const photoOf = new Map<number, string>();
  for (const s of [...shots, ...earlierShots]) if (!photoOf.has(s.recipeId)) photoOf.set(s.recipeId, s.url);
  // The same dish from another week is another recipe, so a photo of it counts here too.
  const bare = [...rows.map((r) => ({ id: r.meal.recipeId, title: r.title })), ...rotation].filter((r) => !photoOf.has(r.id));
  const namesakes = bare.length
    ? await db.select({ title: recipes.title, url: photos.url }).from(photos).innerJoin(recipes, eq(photos.recipeId, recipes.id)).where(eq(recipes.ownerId, week.ownerId)).orderBy(desc(photos.isCover), desc(photos.id))
    : [];
  const photoByName = new Map<string, string>();
  for (const s of namesakes) if (!photoByName.has(dishKey(s.title))) photoByName.set(dishKey(s.title), s.url);
  const optionPhoto = (recipeId: number, title: string, imageUrl: string | null) => photoOf.get(recipeId) ?? imageUrl ?? photoByName.get(dishKey(title)) ?? null;
  // A repeat shows on its card the way it does on the wheel: that recipe's photo, crop and plate, which can be another recipe than the plan's.
  const wheelIds = [...new Set(recipeIds.map(wheelRecipe).filter((id) => id !== null))];
  const [wheelRows, wheelShots] = wheelIds.length
    ? await Promise.all([
        db.select({ id: recipes.id, imageUrl: recipes.imageUrl, plate: recipes.plate, x: recipes.photoFocusX, y: recipes.photoFocusY, zoom: recipes.photoZoom }).from(recipes).where(inArray(recipes.id, wheelIds)),
        db.select({ recipeId: photos.recipeId, url: photos.url }).from(photos).where(inArray(photos.recipeId, wheelIds)).orderBy(desc(photos.isCover), asc(photos.position)),
      ])
    : [[], []];
  const wheelLooks = new Map(
    wheelRows.map(({ id, imageUrl, plate, x, y, zoom }) => [id, { id, plate, photoUrl: wheelShots.find((s) => s.recipeId === id)?.url ?? imageUrl, crop: { x, y, zoom } }]),
  );
  /** `photo` is the plan's own picture of the dish, for when the wheel has none. The crop was set on the wheel's, so it means nothing there. */
  const wheelLook = (recipeId: number, photo: string | null): WheelLook | null => {
    const look = wheelLooks.get(wheelRecipe(recipeId) ?? -1);
    if (!look) return null;
    return look.photoUrl ? look : { ...look, photoUrl: photo, crop: null };
  };
  const stepsBy = new Map<number, string[]>();
  for (const r of rows) if (!stepsBy.has(r.meal.recipeId)) stepsBy.set(r.meal.recipeId, stepsOf(r.method));
  for (const r of rotation) if (!stepsBy.has(r.id)) stepsBy.set(r.id, stepsOf(r.method));
  const ingRows = recipeIds.length
    ? await db
        .select({ recipeId: ingredients.recipeId, slot: ingredients.slot, name: ingredients.name, raw: ingredients.raw, selected: ingredients.selected })
        .from(ingredients)
        .where(inArray(ingredients.recipeId, recipeIds))
        .orderBy(asc(ingredients.position), asc(ingredients.id))
    : [];
  const rowsByRecipe = new Map<number, typeof ingRows>();
  for (const r of ingRows) rowsByRecipe.set(r.recipeId, [...(rowsByRecipe.get(r.recipeId) ?? []), r]);
  const makesOf = new Map([...rows.map((r) => [r.meal.recipeId, r.makes] as const), ...rotation.map((r) => [r.id, r.makes] as const)]);

  /** `meal`: the planned meal it's for, whose changes are worked in. */
  const cookable = (recipeId: number, imageUrl: string | null, meal?: PlanMealRow) => {
    const changes = meal ? changesOf(meal) : [];
    const makes = makesOf.get(recipeId) ?? 1;
    return {
      makes,
      imageUrl: photoOf.get(recipeId) ?? imageUrl,
      wheel: wheelLook(recipeId, photoOf.get(recipeId) ?? imageUrl),
      ingredients: applyChanges(rowsByRecipe.get(recipeId) ?? [], changes).flatMap((r): DeckIngredient[] => {
        const { amount, rest } = splitAmount(portion(r.raw, share(makes)));
        return r.selected ? [{ amount: shortenAmount(amount), name: rest }] : [];
      }),
      steps: [...(stepsBy.get(recipeId) ?? []), ...(meal?.variant ? addedSteps(changes, meal.variant.dish) : [])],
    };
  };

  const titleOf = new Map(rows.map((r) => [r.meal.id, r.meal.title]));
  const recipeTitle = new Map(rows.map((r) => [r.meal.recipeId, r.title]));
  const toDeck = ({ meal, imageUrl, notes, plate, crop }: Pick<(typeof rows)[number], "meal" | "imageUrl" | "notes" | "plate" | "crop">): DeckMeal => {
    const period = meal.period as PlanPeriod;
    const swapOptions: SwapOption[] = dedupeSwaps([
      ...rows
        .filter((r) => r.meal.status === "alternate" && r.meal.alternateOf === (meal.alternateOf ?? meal.id))
        .filter((r) => r.meal.id !== meal.id)
        .map((r): SwapOption => ({ key: `alt:${r.meal.id}`, source: "alternate", title: r.meal.title, variant: labelOf(r.meal), macros: macrosOf(r.meal), minutes: r.meal.minutes, ...cookable(r.meal.recipeId, optionPhoto(r.meal.recipeId, r.title, r.imageUrl), r.meal) })),
      ...rows
        .filter((r) => r.meal.period === period && ["skipped", "swapped", "done"].includes(r.meal.status))
        // Nor its own leftovers, or what it's leftovers of. A repeat under its own name goes in dedupeSwaps.
        .filter((r) => r.meal.recipeId !== meal.recipeId || !(r.meal.leftoverOfKey || meal.leftoverOfKey))
        .map((r): SwapOption => ({ key: `week:${r.meal.id}`, source: "week", title: r.meal.title, variant: labelOf(r.meal), macros: macrosOf(r.meal), minutes: r.meal.minutes, ...cookable(r.meal.recipeId, optionPhoto(r.meal.recipeId, r.title, r.imageUrl), r.meal), when: WHEN[r.meal.status] })),
      ...rotation
        // Ellie, Dec 26: nothing that's already in the plan. One she can trade days with is offered as that instead.
        .filter((r) => r.mealPeriods.includes(RECIPE_PERIOD[period]) && r.id !== meal.recipeId && !planned.has(dishKey(r.title)))
        .map((r): SwapOption => ({ key: `rot:${r.id}`, source: "rotation", title: r.title, macros: macrosOf(r), minutes: r.cookMinutes, ...cookable(r.id, optionPhoto(r.id, r.title, r.imageUrl)) })),
    ].filter((o) => !unwanted(o.title)), { title: meal.title, variant: labelOf(meal) });
    return {
      id: meal.id,
      planKey: meal.planKey,
      date: meal.date,
      period,
      position: meal.position,
      title: meal.title,
      variant: labelOf(meal),
      servings: meal.servings,
      minutes: meal.minutes,
      macros: macrosOf(meal),
      leftoverOf: meal.leftoverOfKey ? byKey.get(meal.leftoverOfKey)?.title ?? null : null,
      ...cookable(meal.recipeId, imageUrl, meal),
      plate,
      crop,
      swapPhotoUrl: optionPhoto(meal.recipeId, recipeTitle.get(meal.recipeId) ?? meal.title, imageUrl),
      status: meal.status as DeckMeal["status"],
      recipeId: meal.recipeId,
      inRotation: onWheel(meal.recipeId),
      rating: meal.rating,
      note: meal.note,
      lastNote: meal.status === "queued" ? lastNote(meal.title) : null,
      recipeNotes: notes,
      swappedTo: meal.swappedTo,
      swappedFor: titleOf.get(meal.swappedTo ?? -1) ?? null,
      swapOptions,
    };
  };
  const uses = usesUp(week.raw);
  const meals = queued.map((r) => ({ ...toDeck(r), uses: uses.get(r.meal.planKey) }));

  // Totals for every day, not just one: which day is "today" is the device's call (see useToday).
  const eatenByDate: Record<string, PlanMacros> = {};
  for (const r of rows) {
    if (r.meal.status !== "done") continue;
    const m = macrosOf(r.meal);
    const sum = (eatenByDate[r.meal.date] ??= { calories: 0, proteinG: 0, fatG: 0, fiberG: 0, carbsG: 0 });
    sum.calories += m.calories;
    sum.proteinG += m.proteinG;
    sum.fatG += m.fatG;
    sum.fiberG += m.fiberG;
    sum.carbsG = (sum.carbsG ?? 0) + (m.carbsG ?? 0);
  }
  const now = new Date();
  const serverToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  return {
    weekOf: week.weekOf,
    meals,
    skipped: skipped.map(toDeck),
    made: made.map(toDeck),
    // A list to look back on, so no swap options, ingredients or steps: the recipe sheet loads its own.
    earlier: earlier.map(({ meal, imageUrl, plate, crop }) => ({
      id: meal.id,
      planKey: meal.planKey,
      date: meal.date,
      period: meal.period as PlanPeriod,
      position: meal.position,
      title: meal.title,
      variant: labelOf(meal),
      servings: meal.servings,
      minutes: meal.minutes,
      macros: macrosOf(meal),
      leftoverOf: null,
      imageUrl: photoOf.get(meal.recipeId) ?? imageUrl,
      plate,
      crop,
      status: meal.status as DeckMeal["status"],
      recipeId: meal.recipeId,
      inRotation: onWheel(meal.recipeId),
      rating: meal.rating,
      note: meal.note,
      swapOptions: [],
      ingredients: [],
      steps: [],
    })),
    today: {
      date: serverToday,
      eatenByDate,
      targets: { calories: week.targets.calories, proteinG: week.targets.protein_g, fatG: week.targets.fat_g, fiberG: week.targets.fiber_g },
    },
  };
}

/* --------------------------------------------------------------- actions --- */

async function getMeal(id: number) {
  const [meal] = await db.select().from(planMeals).where(and(eq(planMeals.id, id), mealOf(await me())));
  if (!meal) throw new Error("That meal isn't in the plan anymore.");
  return meal;
}

/**
 * The meal now in this card's place. The deck keeps a card's id after a swap
 * until the page refreshes, and Next runs actions one at a time, so "Made it"
 * tapped right after a swap arrives naming the swapped-out row.
 */
async function current(id: number) {
  let meal = await getMeal(id);
  for (let hop = 0; hop < 10 && meal.status === "swapped" && meal.swappedTo; hop++) {
    meal = await getMeal(meal.swappedTo);
  }
  return meal;
}

export async function markDone(id: number) {
  const meal = await current(id);
  if (meal.status !== "queued") return;
  await db.transaction(async (tx) => {
    // The status check is in the update itself, so two quick taps can't log two cooks.
    const done = await tx
      .update(planMeals)
      .set({ status: "done", actedAt: new Date() })
      .where(and(eq(planMeals.id, meal.id), eq(planMeals.status, "queued")))
      .returning({ id: planMeals.id });
    if (done.length) await tx.insert(cooks).values({ recipeId: meal.recipeId });
  });
}

export async function markSkipped(id: number) {
  const meal = await current(id);
  await db
    .update(planMeals)
    .set({ status: "skipped", actedAt: new Date(), swappedTo: null })
    .where(and(eq(planMeals.id, meal.id), eq(planMeals.status, "queued")));
}

/**
 * Puts something else in this card's place. Keys: "alt:<plan meal id>" (one
 * of Claude's alternates), "week:<plan meal id>" (a meal skipped or swapped out
 * earlier this week), "rot:<recipe id>" (a Rotation recipe), "trade:<plan meal id>"
 * (feedback r5: another meal still to come; the two exchange days).
 * Feedback r8: the grocery list stays as it is. By the time she swaps, she has shopped.
 */
export async function swapMeal(id: number, optionKey: string): Promise<void> {
  const meal = await current(id);
  if (meal.status !== "queued") return;
  id = meal.id;
  const [kind, raw] = optionKey.split(":");
  const ref = Number(raw);
  if (!Number.isInteger(ref)) throw new Error(`Unknown swap option "${optionKey}".`);
  const owner = await me();
  // The key comes from the browser, so what it points at has to be this person's as well.
  if (kind === "alt" || kind === "week") await getMeal(ref);

  if (kind === "trade") {
    const other = await current(ref);
    if (other.status !== "queued" || other.id === meal.id) return;
    if (other.weekId !== meal.weekId || other.period !== meal.period) throw new Error("Those two can't trade places.");
    await db.transaction(async (tx) => {
      await tx.update(planMeals).set({ date: other.date, position: other.position }).where(eq(planMeals.id, meal.id));
      await tx.update(planMeals).set({ date: meal.date, position: meal.position }).where(eq(planMeals.id, other.id));
    });
    return;
  }

  await db.transaction(async (tx) => {
    let replacementId: number;
    const slot = { date: meal.date, period: meal.period, position: meal.position, weekId: meal.weekId };

    if (kind === "alt") {
      // The alternate takes this card's place; the original becomes one of its alternates.
      await tx.update(planMeals).set({ status: "queued", ...slot }).where(eq(planMeals.id, ref));
      replacementId = ref;
    } else if (kind === "week") {
      const [source] = await tx.select().from(planMeals).where(eq(planMeals.id, ref));
      if (!source) throw new Error("That meal isn't in the plan anymore.");
      const [row] = await tx
        .insert(planMeals)
        .values({
          ...slot,
          recipeId: source.recipeId,
          variant: source.variant,
          leftoverOfKey: source.leftoverOfKey,
          planKey: `${meal.planKey}~week${ref}`,
          title: source.title,
          servings: source.servings,
          minutes: source.minutes,
          calories: source.calories,
          proteinG: source.proteinG,
          carbsG: source.carbsG,
          fatG: source.fatG,
          fiberG: source.fiberG,
        })
        .returning({ id: planMeals.id });
      replacementId = row.id;
    } else if (kind === "rot") {
      const [recipe] = await tx.select().from(recipes).where(and(eq(recipes.id, ref), eq(recipes.ownerId, owner)));
      if (!recipe) throw new Error("That recipe is gone.");
      const [row] = await tx
        .insert(planMeals)
        .values({
          ...slot,
          recipeId: recipe.id,
          planKey: `${meal.planKey}~rot${ref}`,
          title: recipe.title,
          servings: 1,
          minutes: recipe.cookMinutes,
          calories: recipe.calories,
          proteinG: recipe.proteinG,
          carbsG: recipe.carbsG,
          fatG: recipe.fatG,
          fiberG: recipe.fiberG,
        })
        .returning({ id: planMeals.id });
      replacementId = row.id;
    } else {
      throw new Error(`Unknown swap option "${optionKey}".`);
    }

    await tx
      .update(planMeals)
      .set({ status: "swapped", swappedTo: replacementId, actedAt: new Date() })
      .where(eq(planMeals.id, id));
  });
}

/**
 * Feedback r5: a skipped or swapped-out meal goes back in the plan on `date`. What it was swapped for stays where it is,
 * and `swappedTo` is kept so putBackMeal knows which of the two it was.
 */
export async function restoreMeal(id: number, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("That isn't a date.");
  const meal = await getMeal(id);
  if (meal.status !== "skipped" && meal.status !== "swapped") return;
  const onDay = await db
    .select({ period: planMeals.period, position: planMeals.position })
    .from(planMeals)
    .where(and(eq(planMeals.weekId, meal.weekId), eq(planMeals.date, date), eq(planMeals.status, "queued")))
    .orderBy(asc(planMeals.position), asc(planMeals.id));
  await db
    .update(planMeals)
    // Until Jan 1 a skipped meal could hold why it was. That doesn't go with it, or it would turn up as her note once it's made.
    .set({ status: "queued", actedAt: null, date, position: slotPosition(onDay, meal.period as PlanPeriod, meal.position), ...(meal.status === "skipped" ? { note: null } : null) })
    .where(and(eq(planMeals.id, id), eq(planMeals.status, meal.status)));
}

/** Undoes restoreMeal: skipped or swapped out again, in its old place. */
export async function putBackMeal(id: number, place: { date: string; position: number }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(place.date) || !Number.isInteger(place.position)) throw new Error("That isn't a place in the plan.");
  const meal = await getMeal(id);
  await db
    .update(planMeals)
    .set({ status: meal.swappedTo ? "swapped" : "skipped", actedAt: new Date(), date: place.date, position: place.position })
    .where(and(eq(planMeals.id, id), eq(planMeals.status, "queued")));
}

const LOGGED = "made~";

/**
 * "I made this", on a recipe that wasn't planned: a meal made on `date`. It joins the plan when that covers the day, so it's in
 * Last week too; otherwise it goes in a week of its own that's never the plan. Hands back the meal.
 */
export async function logMade(recipeId: number, date: string, period: PlanPeriod): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("That isn't a date.");
  if (!(PLAN_PERIODS as readonly string[]).includes(period)) throw new Error("That isn't a meal.");
  const owner = await me();
  const [[recipe], now] = await Promise.all([db.select().from(recipes).where(and(eq(recipes.id, recipeId), eq(recipes.ownerId, owner))), getCurrentWeek()]);
  if (!recipe) throw new Error("That recipe is gone.");
  const days = now ? (Date.parse(date) - Date.parse(now.weekOf)) / 86_400_000 : -1;
  return db.transaction(async (tx) => {
    let weekId = days >= 0 && days < 7 ? now!.id : null;
    if (weekId === null) {
      const log = and(eq(planWeeks.ownerId, owner), eq(planWeeks.isLog, true));
      await tx.insert(planWeeks).values({ ownerId: owner, weekOf: date, raw: "", isLog: true }).onConflictDoNothing();
      [{ id: weekId }] = await tx.select({ id: planWeeks.id }).from(planWeeks).where(log);
    }
    const onDay = await tx.select({ period: planMeals.period, position: planMeals.position }).from(planMeals).where(and(eq(planMeals.weekId, weekId), eq(planMeals.date, date), eq(planMeals.status, "done")));
    const { title, calories, proteinG, carbsG, fatG, fiberG } = recipe;
    const [meal] = await tx
      .insert(planMeals)
      .values({ weekId, recipeId, planKey: `${LOGGED}${recipeId}`, date, period, position: slotPosition(onDay, period, 0), title, minutes: recipe.cookMinutes, status: "done", actedAt: new Date(), calories, proteinG, carbsG, fatG, fiberG })
      .returning({ id: planMeals.id });
    await tx.insert(cooks).values({ recipeId });
    return meal.id;
  });
}

/** Undoes logMade: the meal, its stars and its cook. A photo added to it stays with the recipe. */
export async function unlogMade(id: number) {
  const owner = await me();
  await db.transaction(async (tx) => {
    const [gone] = await tx.delete(planMeals).where(and(eq(planMeals.id, id), mealOf(owner), like(planMeals.planKey, `${LOGGED}%`))).returning({ recipeId: planMeals.recipeId });
    if (!gone) return;
    const [cook] = await tx.select({ id: cooks.id }).from(cooks).where(eq(cooks.recipeId, gone.recipeId)).orderBy(desc(cooks.cookedAt), desc(cooks.id)).limit(1);
    if (cook) await tx.delete(cooks).where(eq(cooks.id, cook.id));
  });
}

/** Whether she has made anything at all. */
export async function hasMade(): Promise<boolean> {
  const [row] = await db.select({ id: planMeals.id }).from(planMeals).where(and(mealOf(await me()), eq(planMeals.status, "done"))).limit(1);
  return !!row;
}

const COPY = "~again";

/** Ellie, Dec 26: any meal in History can be made again. The old one keeps its day and rating; a copy joins this week's plan on `date`. */
export async function addMealAgain(id: number, date: string): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("That isn't a date.");
  const [meal, week] = [await getMeal(id), await getCurrentWeek()];
  if (!week) throw new Error("There's no week to add it to.");
  const onDay = await db
    .select({ period: planMeals.period, position: planMeals.position })
    .from(planMeals)
    .where(and(eq(planMeals.weekId, week.id), eq(planMeals.date, date), eq(planMeals.status, "queued")))
    .orderBy(asc(planMeals.position), asc(planMeals.id));
  const { recipeId, variant, period, title, servings, minutes, calories, proteinG, carbsG, fatG, fiberG } = meal;
  const [row] = await db
    .insert(planMeals)
    .values({
      weekId: week.id,
      planKey: `${meal.planKey}${COPY}${id}`,
      date,
      position: slotPosition(onDay, period as PlanPeriod, meal.position),
      ...{ recipeId, variant, period, title, servings, minutes, calories, proteinG, carbsG, fatG, fiberG },
    })
    .returning({ id: planMeals.id });
  return row.id;
}

/** Undoes addMealAgain, while the copy is still waiting to be made. */
export async function removeMealCopy(id: number) {
  await db.delete(planMeals).where(and(eq(planMeals.id, id), mealOf(await me()), eq(planMeals.status, "queued"), like(planMeals.planKey, `%${COPY}%`)));
}

/** Reverses the last done/skip/swap on this card. */
export async function undoMeal(id: number): Promise<void> {
  let meal = await getMeal(id);
  // Swapped, then the swapped-in meal was marked: the last thing done on this
  // card is that mark, so undo it and leave the swap. Resetting the original
  // instead would put two meals in one slot.
  const tail = await current(id);
  if (tail.id !== meal.id && tail.status !== "queued") {
    meal = tail;
    id = tail.id;
  }
  // Swapped twice before the page refreshed: the last thing done is the last swap, not the first.
  while (meal.status === "swapped" && meal.swappedTo && meal.swappedTo !== tail.id) {
    meal = await getMeal(meal.swappedTo);
    id = meal.id;
  }
  let place: { date: string; position: number } | null = null;
  await db.transaction(async (tx) => {
    if (meal.status === "done") {
      // Remove the cook this card logged: the newest one for the recipe.
      const [cook] = await tx
        .select({ id: cooks.id })
        .from(cooks)
        .where(eq(cooks.recipeId, meal.recipeId))
        .orderBy(desc(cooks.cookedAt))
        .limit(1);
      if (cook) await tx.delete(cooks).where(eq(cooks.id, cook.id));
    }
    if (meal.status === "swapped" && meal.swappedTo) {
      const [replacement] = await tx.select().from(planMeals).where(eq(planMeals.id, meal.swappedTo));
      if (replacement?.status === "queued") {
        // It may have traded days since the swap, so the meal goes back where its stand-in is now.
        place = { date: replacement.date, position: replacement.position };
        if (replacement.alternateOf !== null) {
          await tx.update(planMeals).set({ status: "alternate" }).where(eq(planMeals.id, replacement.id));
        } else {
          await tx.delete(planMeals).where(eq(planMeals.id, replacement.id));
        }
      }
    }
    if (meal.status !== "queued" && meal.status !== "alternate") {
      await tx
        .update(planMeals)
        .set({ status: "queued", actedAt: null, swappedTo: null, ...(meal.status === "skipped" ? { note: null } : null), ...(place ?? {}) })
        .where(eq(planMeals.id, id));
    }
  });
}

/* --------------------------------------------------------------- variants --- */

/** A recipe's variants: every different change she has planned or made it with, the newest first. */
export async function getVariants(recipeId: number): Promise<VariantLine[]> {
  if (process.env.OFFLINE_DB === "1") return [];
  const rows = await db
    .select({ id: planMeals.id, date: planMeals.date, status: planMeals.status, variant: planMeals.variant })
    .from(planMeals)
    .where(and(mealOf(await me()), eq(planMeals.recipeId, recipeId), isNotNull(planMeals.variant), inArray(planMeals.status, ["queued", "done", "skipped"])))
    .orderBy(desc(planMeals.date), desc(planMeals.id));
  const lines = new Map<string, VariantLine>();
  for (const r of rows) {
    const label = labelOf(r);
    if (!label) continue;
    const line = { mealId: r.id, label, changes: changesOf(r), date: r.date, made: r.status === "done" };
    // The last time it was made says more than a day it's only planned for.
    if (!lines.has(label) || (line.made && !lines.get(label)!.made)) lines.set(label, line);
  }
  return [...lines.values()];
}

/**
 * A variant that isn't one after all: Claude's dish becomes a recipe of its own, and every meal with the same change moves to
 * it, with its photos and the times it was made. On the wheel if the recipe it came from is. Hands back the new recipe.
 */
export async function splitVariant(mealId: number): Promise<number> {
  const meal = await current(mealId);
  const label = labelOf(meal);
  if (!label || !meal.variant) throw new Error("That meal is the recipe as saved.");
  const owner = await me();
  const onWheel = (await getOnWheel())(meal.recipeId);
  const { dish } = meal.variant;
  return db.transaction(async (tx) => {
    const from = meal.recipeId;
    const all = await tx.select().from(planMeals).where(and(mealOf(owner), eq(planMeals.recipeId, from), isNotNull(planMeals.variant)));
    const same = all.filter((m) => labelOf(m) === label);
    const id = await insertRecipe(tx, owner, { ...dish, variant_of: null }, meal.period as PlanPeriod);
    await tx.update(recipes).set({ forkedFromId: from }).where(eq(recipes.id, id));
    if (onWheel) await addToRotation(tx, owner, id);
    // A swap the plan put on her recipe goes too, unless she chose it since or another variant uses it.
    const others = all.filter((m) => labelOf(m) !== label).flatMap(changesOf).flatMap((c) => (c.kind === "swap" ? [c.line] : []));
    const kept = same.flatMap(changesOf).flatMap((c) => (c.kind === "swap" && c.kept && !others.includes(c.line) ? [c.line] : []));
    if (kept.length) await tx.delete(ingredients).where(and(eq(ingredients.recipeId, from), eq(ingredients.selected, false), inArray(ingredients.raw, kept)));
    for (const m of same) {
      const variant = { ...m.variant!, split: { recipeId: from, title: m.title, macros: macrosOf(m) } };
      // "Leftover sandwich" keeps its name.
      const title = m.leftoverOfKey ? m.title : dish.title.trim();
      await tx.update(planMeals).set({ recipeId: id, variant, title, ...macroColumns(dish.macros) }).where(eq(planMeals.id, m.id));
      await tx.update(photos).set({ recipeId: id, isCover: false }).where(and(eq(photos.planMealId, m.id), eq(photos.recipeId, from)));
      if (m.status !== "done" || !m.actedAt) continue;
      // Marking it made logged a cook at the same moment.
      const [cook] = await tx.select({ id: cooks.id, off: sql<number>`abs(extract(epoch from ${cooks.cookedAt} - ${m.actedAt.toISOString()}::timestamp))::float` }).from(cooks).where(eq(cooks.recipeId, from)).orderBy(sql`2`).limit(1);
      if (cook && cook.off < 60) await tx.update(cooks).set({ recipeId: id }).where(eq(cooks.id, cook.id));
    }
    return id;
  });
}

/** Undoes splitVariant. */
export async function unsplitVariant(recipeId: number): Promise<void> {
  const owner = await me();
  await db.transaction(async (tx) => {
    const moved = await tx.select().from(planMeals).where(and(mealOf(owner), eq(planMeals.recipeId, recipeId)));
    const from = moved.find((m) => m.variant?.split)?.variant!.split!.recipeId;
    const [there] = from === undefined ? [] : await tx.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.id, from), eq(recipes.ownerId, owner)));
    // Deleting a recipe deletes its history, so only when every meal has somewhere to go back to.
    if (!there || moved.some((m) => m.variant?.split?.recipeId !== there.id)) throw new Error("That can't be undone anymore.");
    for (const m of moved) {
      const { split, ...variant } = m.variant!;
      await keepSwaps(tx, there.id, variant.changes);
      const { calories, proteinG, carbsG, fatG, fiberG } = split!.macros;
      await tx.update(planMeals).set({ recipeId: there.id, variant, title: split!.title, calories, proteinG, carbsG, fatG, fiberG }).where(eq(planMeals.id, m.id));
    }
    await tx.update(photos).set({ recipeId: there.id }).where(eq(photos.recipeId, recipeId));
    await tx.update(cooks).set({ recipeId: there.id }).where(eq(cooks.recipeId, recipeId));
    await tx.delete(recipes).where(and(eq(recipes.id, recipeId), eq(recipes.ownerId, owner)));
  });
}

/** Count of plan meals, for the import screen's "this replaces" note. */
export async function weekMealCount(weekId: number) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(planMeals)
    .where(and(mealOf(await me()), eq(planMeals.weekId, weekId), inArray(planMeals.status, ["queued", "done", "skipped", "swapped"])));
  return row?.n ?? 0;
}

/* ---------------------------------------------------- cooked sheet + wheel --- */


/** Recipe ids in the Rotation list: the only `meal plan` recipes the wheel shows. */
export async function getRotationRecipeIds(): Promise<Set<number>> {
  if (process.env.OFFLINE_DB === "1") return new Set();
  const rows = await db
    .select({ id: listMembers.recipeId })
    .from(listMembers)
    .innerJoin(lists, eq(listMembers.listId, lists.id))
    .where(and(eq(lists.ownerId, await me()), eq(lists.name, ROTATION_LIST)));
  return new Set(rows.map((r) => r.id));
}

/** Read-only: what the cooked sheet needs for one plan meal, or null if it's gone. */
export async function getCookedMeal(mealId: number): Promise<CookedMeal | null> {
  if (process.env.OFFLINE_DB === "1") return null;
  const [row] = await db
    .select({ meal: planMeals, imageUrl: recipes.imageUrl, plate: recipes.plate, crop: { x: recipes.photoFocusX, y: recipes.photoFocusY, zoom: recipes.photoZoom } })
    .from(planMeals)
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .where(and(eq(planMeals.id, mealId), mealOf(await me())));
  if (!row) return null;
  const { meal, imageUrl, plate, crop } = row;
  const onWheel = await getOnWheel();
  const [photo] = await db
    .select({ url: photos.url })
    .from(photos)
    .where(eq(photos.recipeId, meal.recipeId))
    .orderBy(desc(photos.isCover), asc(photos.position))
    .limit(1);
  return {
    mealId: meal.id,
    recipeId: meal.recipeId,
    title: meal.title,
    rating: meal.rating,
    note: meal.note,
    inRotation: onWheel(meal.recipeId),
    period: meal.period as PlanPeriod,
    photoUrl: photo?.url ?? null,
    imageUrl,
    plate,
    crop,
  };
}

/** Writes. Rating is 1 to 5, or null for none; the note is trimmed, empty means none. */
export async function rateMealRow(mealId: number, rating: number | null, note: string) {
  const r = rating === null ? null : Math.round(rating);
  if (r !== null && (!Number.isInteger(r) || r < 1 || r > 5)) throw new Error("Rating is 1 to 5.");
  await db
    .update(planMeals)
    .set({ rating: r, note: note.trim() || null })
    .where(and(eq(planMeals.id, mealId), mealOf(await me())));
}

/** Writes. Adds the meal's recipe to the Rotation list (made if it doesn't exist yet), unless that dish is on the wheel already. */
export async function saveMealToWheel(mealId: number) {
  const meal = await getMeal(mealId);
  if ((await getOnWheel())(meal.recipeId)) return;
  const owner = await me();
  await db.transaction((tx) => addToRotation(tx, owner, meal.recipeId));
}

async function addToRotation(tx: Tx, owner: number, recipeId: number) {
  let [list] = await tx.select({ id: lists.id }).from(lists).where(and(eq(lists.ownerId, owner), eq(lists.name, ROTATION_LIST)));
  if (!list) {
    [list] = await tx.insert(lists).values({ ownerId: owner, name: ROTATION_LIST }).returning({ id: lists.id });
  }
  await tx.insert(listMembers).values({ listId: list.id, recipeId }).onConflictDoNothing();
}

/** Where the Groceries button goes: this week's list if there is one, else the lists page. */
export async function getGroceriesHref(): Promise<string> {
  const week = await getCurrentWeek();
  return week?.groceryListId ? `/groceries?list=${week.groceryListId}` : "/groceries";
}
