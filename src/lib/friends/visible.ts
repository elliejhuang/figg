/** Who and what others can see at all (server only). Used by everything that reads or copies. */
import { and, eq, exists, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import { people, planMeals, planWeeks, recipes } from "@/db/schema";

/** Someone invited who never came has no profile. */
export const here = isNotNull(people.joinedAt);
export const made = eq(planMeals.status, "done");

/**
 * A recipe others may open or save: one its owner has made. What someone shares is the meals they've made (Ellie, Dec 27), so
 * a recipe they've only saved stays theirs, also from someone trying its number.
 */
export const canSee = (me: number) => and(here, or(eq(recipes.ownerId, me), exists(db.select({ id: planMeals.id }).from(planMeals).innerJoin(planWeeks, eq(planMeals.weekId, planWeeks.id)).where(and(eq(planMeals.recipeId, recipes.id), eq(planWeeks.ownerId, recipes.ownerId), made)))));
