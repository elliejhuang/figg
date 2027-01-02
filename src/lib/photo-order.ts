import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { photos } from "@/db/schema";

/**
 * Before a new main photo goes in: the new one gets the old one's place, returned here, and the old one goes before it. What comes
 * after the main photo is what the plate swipes through (lib/recipe-photos.ts), and one she replaced shouldn't come back there.
 */
export async function makeWayForCover(recipeId: number): Promise<number | null> {
  const all = await db.select({ id: photos.id, position: photos.position }).from(photos).where(eq(photos.recipeId, recipeId)).orderBy(desc(photos.isCover), asc(photos.position));
  if (!all.length) return null;
  await db.update(photos).set({ isCover: false }).where(eq(photos.recipeId, recipeId));
  await db.update(photos).set({ position: Math.min(...all.map((p) => p.position)) - 1 }).where(eq(photos.id, all[0].id));
  return all[0].position;
}
