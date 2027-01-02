/**
 * The meal deck's view model: what the deck UI receives and calls back with.
 * The import and database side (Phase 1) produce these; the deck component
 * (Phase 2) only ever sees these shapes, so the two can be built apart.
 */

import type { SlotOption } from "@/lib/slots";
import type { Change, VariantDish } from "./variant";

/** How one planned meal differs from its recipe, with Claude's whole dish kept so it can become a recipe of its own. */
export type MealVariant = {
  changes: Change[];
  dish: VariantDish & { minutes?: number | null };
  /** Set once she split it out: what the meal was before, for Undo. It no longer counts as a variant. */
  split?: { recipeId: number; title: string; macros: PlanMacros };
};

export const PLAN_PERIODS = ["breakfast", "lunch", "snack", "dinner", "dessert"] as const;
export type PlanPeriod = (typeof PLAN_PERIODS)[number];

export const PERIOD_LABEL: Record<PlanPeriod, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snack: "Snack",
  dinner: "Dinner",
  dessert: "Dessert",
};

/** Per serving. Shown in this order: calories, protein, fat, fiber. Carbs are kept but not on the card. */
export type PlanMacros = {
  calories: number;
  proteinG: number;
  fatG: number;
  fiberG: number;
  carbsG: number | null;
};

/** Card grounds: four pale tones from the palette, all for dark (#222) text. */
export const PERIOD_COLOR: Record<PlanPeriod, string> = {
  breakfast: "var(--color-honey)",
  lunch: "var(--color-blush)",
  snack: "var(--color-sage)",
  dinner: "var(--color-lilac)",
  dessert: "var(--color-sage)",
};

export type MealStatus = "queued" | "done" | "skipped" | "swapped";

/** How a dish on the wheel looks there: its photo, if it has one, and the plate it's on. */
export type WheelLook = { id: number; plate: string | null; photoUrl: string | null; crop: { x: number; y: number; zoom: number } | null };

/** Something a card can be swapped for. */
export type SwapOption = {
  /** Stable key to pass back to onSwap. */
  key: string;
  /** "alternate": Claude's other version of this meal. "week": another meal this week, same period. "rotation": a saved favourite. */
  source: "alternate" | "week" | "rotation";
  title: string;
  macros: PlanMacros;
  minutes: number | null;
  imageUrl: string | null;
  /** Feedback r5: which day a "week" option is on now, or "Skipped". */
  when?: string;
  /** Set when the dish is on the wheel, so a card just swapped in shows it. */
  wheel?: WheelLook | null;
  /** "+ oranges": what this one changes about the recipe. */
  variant?: string | null;
  /** Feedback r7: so a card just swapped in has its two tabs filled before the page refreshes. */
  ingredients?: DeckIngredient[];
  makes?: number;
  steps?: string[];
};

export type DeckMeal = {
  id: number;
  /** Claude's id for it, e.g. "mon-dinner". */
  planKey: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  period: PlanPeriod;
  /** Eating order within the week, as Claude listed it. */
  position: number;
  title: string;
  /** What's different from the recipe that day: "+ oranges". */
  variant?: string | null;
  servings: number;
  /** How many servings its recipe makes. The ingredients here are already for what's shown (`forServings`). */
  makes?: number;
  minutes: number | null;
  macros: PlanMacros;
  /** Title of the meal this is leftovers of, if any: "Leftover beef skillet". */
  leftoverOf: string | null;
  /** Her leftovers this meal uses up, as Claude named them: "spinach". */
  uses?: string[];
  imageUrl: string | null;
  /** The plate picked for the recipe, if any. */
  plate?: string | null;
  /** How that photo sits in its circle. */
  crop?: Crop | null;
  /** For the swap sheet: the same, or a photo of the same dish from another week. */
  swapPhotoUrl?: string | null;
  status: MealStatus;
  /** Recipe to open in cook mode. */
  recipeId: number;
  /** True when the recipe is already in the Rotation list (the wheel). */
  inRotation?: boolean;
  /** How it looks on the wheel, for its plate on the Plan card. Null when it isn't there. */
  wheel?: WheelLook | null;
  /** What she thought of it, once made. */
  rating?: number | null;
  note?: string | null;
  /** What she wrote the last time she made this dish, for a meal still to come. */
  lastNote?: LastNote | null;
  /** The notes kept with the recipe itself. */
  recipeNotes?: string | null;
  /** For a meal swapped out: the plan meal that took its place, and that one's name. */
  swappedTo?: number | null;
  swappedFor?: string | null;
  swapOptions: SwapOption[];
  /** The recipe's ingredients with amounts as written. Empty when unknown (e.g. after a swap). */
  ingredients: DeckIngredient[];
  /** Feedback r5: how to make it, one line per step. Empty when unknown (e.g. right after a swap). */
  steps: string[];
};

/** A recipe she has already, for "You already have this one". */
export type SavedTwin = { id: number; title: string; plate: string | null; photoUrl: string | null; crop: { x: number; y: number; zoom: number } };

/** One she's adding, as much of it as says whether it's like one she has. */
export type NewDish = { title: string; servings: number; slots: { options: SlotOption[] }[]; method: string | null; mealPeriods: string[]; sourceUrl: string | null };
/** A recipe of hers that a new one is close to, and what merging would put on it. */
export type Similar = { saved: SavedTwin; swaps: { out: string; line: string }[]; sides: string[] };

export type DeckIngredient = { name: string; amount: string };

export type DayProgress = {
  /** The server's idea of today. The deck replaces it with the device's date once it's on screen. */
  date: string;
  /** What was marked done, by meal date, so any day's total is a lookup. */
  eatenByDate: Record<string, PlanMacros>;
  targets: Partial<Pick<PlanMacros, "calories" | "proteinG" | "fatG" | "fiberG">>;
};

/** Everything the deck screen renders. Meals come in eating order. */
export type DeckData = {
  weekOf: string;
  meals: DeckMeal[];
  /** Meals skipped or swapped out this week that aren't back in the plan, so they can still be made. */
  skipped?: DeckMeal[];
  /** Feedback r8: meals made this week, for the log. */
  made?: DeckMeal[];
  /** Meals made or skipped in the weeks before this one, newest first. */
  earlier?: DeckMeal[];
  today: DayProgress;
};

/**
 * Where a meal of `period` belongs among the meals already on a day: with its own kind, else right after the
 * last earlier one. Shared by the deck (at once) and the server (to save), so they agree.
 */
export function slotPosition(onDay: { period: string; position: number }[], period: PlanPeriod, fallback: number): number {
  const rank = (p: string) => (PLAN_PERIODS as readonly string[]).indexOf(p);
  const same = onDay.find((m) => m.period === period);
  if (same) return same.position;
  const before = onDay.filter((m) => rank(m.period) < rank(period)).map((m) => m.position);
  if (before.length) return Math.max(...before);
  return onDay.length ? Math.min(...onDay.map((m) => m.position)) : fallback;
}

/** Eating order: by day, then Claude's order, then the time of day. */
export function byEatingOrder(a: DeckMeal, b: DeckMeal): number {
  return a.date.localeCompare(b.date) || a.position - b.position || PLAN_PERIODS.indexOf(a.period) - PLAN_PERIODS.indexOf(b.period) || a.id - b.id;
}

/** What the deck can ask for. Each returns once the change is saved. */
export type DeckActions = {
  done(mealId: number): Promise<void>;
  skip(mealId: number): Promise<void>;
  /** "trade:<meal id>" exchanges two queued meals' days; doing it again puts them back. */
  swap(mealId: number, optionKey: string): Promise<void>;
  /** Feedback r5: puts a skipped or swapped-out meal back in the plan on `date`. */
  restore(mealId: number, date: string): Promise<void>;
  /** Ellie, Dec 26: "remake them". Adds a fresh copy of a meal to this week, on `date`, and hands back its id. */
  again?(mealId: number, date: string): Promise<number>;
  /** Takes that copy out again, unless it has been made or skipped since. */
  unagain?(copyId: number): Promise<void>;
  /** Undoes a restore: skipped or swapped out again, in its old place. */
  putBack(mealId: number, place: { date: string; position: number }): Promise<void>;
  /** Reverts the most recent done/skip/swap. */
  undo(mealId: number): Promise<void>;
  /** A variant that isn't one after all becomes a recipe of its own. Hands back that recipe's id. */
  split?(mealId: number): Promise<number>;
  /** Whether this meal's dish should be planned again. Null leaves it to the stars. Hands back what it was before, for Undo. */
  judge?(mealId: number, verdict: Verdict | null): Promise<Verdict | null>;
  /** Undoes a split: back to being a variant, and the recipe it made is gone. */
  unsplit?(recipeId: number): Promise<void>;
};

/** Her newest note on a dish, and the day of the meal it was about. */
export type LastNote = { text: string; date: string };

/** Why a dish shouldn't come back. Claude is told in these words. */
export const NO_REASONS = ["Didn’t like it", "Sick of it", "Too much work", "Not filling"] as const;
/**
 * Said outright about a dish, by a tap. It wins over the stars. `until` (YYYY-MM-DD) is the day a muted one comes back, and
 * `then` what it goes back to when that isn't nothing: a heart she gave it, or the heart a dish with low stars needs to come back at all.
 */
export type Verdict = { verdict: "again" | "no"; reasons: string[]; note: string; until?: string | null; then?: "again" };
/** What one of the three buttons on a dish says (Ellie, Jan 1: "a heart, the mute, and then the cancel"). */
export type Say = "love" | "mute" | "delete";
/** How long a mute lasts. */
export const MUTE_DAYS = 28;
/** The day a dish muted on `today` comes back. */
export const muteUntil = (today: string) => new Date(Date.parse(`${today}T12:00:00Z`) + MUTE_DAYS * 86_400_000).toISOString().slice(0, 10);
/** "Jan 29" */
export const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export type DishVerdict = Verdict & { /** lib/dish-key */ key: string; title: string };

/** What the cooked sheet shows and edits for one meal that was made. */
export type CookedMeal = {
  mealId: number;
  recipeId: number;
  title: string;
  rating: number | null;
  note: string | null;
  inRotation: boolean;
  /** Colours the recipe when it's opened from here. */
  period?: PlanPeriod;
  photoUrl: string | null;
  /** The recipe's picture, for when this time has no photo of its own. */
  imageUrl?: string | null;
  /** The plate picked for the recipe, if any. */
  plate?: string | null;
  /** How the photo shown first sits in its circle. */
  crop?: Crop | null;
};

type Crop = { x: number; y: number; zoom: number };

/** One tile of the meal history: a time she made something, and how its photo sits on its plate. */
export type MadeTime = CookedMeal & {
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** The plate picked for the recipe, if any. */
  plate: string | null;
  crop: Crop | null;
};

/** A saved recipe's own numbers, per serving, as the check-in sends them to Claude. */
export type SavedNumbers = { title: string; servings: number; calories: number; proteinG: number; carbsG: number | null; fatG: number; fiberG: number | null; /** On the wheel or made before, not just an option Claude once offered. */ known: boolean; /** What's in it and how it's made, to tell a variant of it. */ slots?: { options: SlotOption[] }[]; steps?: string[] };

/** A variant as its recipe lists it, one line however often it was planned. */
export type VariantLine = { /** The newest meal like it. */ mealId: number; label: string; changes: Change[]; date: string; made: boolean };
