import { dishKey } from "@/lib/dish-key";
import type { listRecipes } from "@/lib/queries";
import type { DishLook } from "./checkin";
import { PLAN_PERIODS, type PlanPeriod } from "./types";

/** Which meal a recipe is for. A lunch and dinner recipe takes dinner's. */
export const periodFor = (periods: string[]): PlanPeriod => (periods.includes("main") ? "dinner" : (PLAN_PERIODS.find((p) => periods.includes(p)) ?? "dinner"));

/** Every recipe's picture, plate and meal, by its dish, for a list that only has names. The newest one with a picture wins. */
export function looksOf(all: Awaited<ReturnType<typeof listRecipes>>): Record<string, DishLook> {
  const looks: Record<string, DishLook> = {};
  for (const r of all) {
    const key = dishKey(r.title);
    const had = looks[key];
    if (had && (had.photoUrl || had.imageUrl || !(r.coverPhotoUrl || r.imageUrl))) continue;
    looks[key] = { recipeId: r.id, period: periodFor(r.mealPeriods), photoUrl: r.coverPhotoUrl, imageUrl: r.imageUrl, plate: r.plate, crop: { x: r.photoFocusX, y: r.photoFocusY, zoom: r.photoZoom } };
  }
  return looks;
}
