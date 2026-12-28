"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, inArray, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import { faces, follows, ingredients, mealComments, mealLikes, people, photos, planMeals, recipes } from "@/db/schema";
import { mealOf } from "@/lib/auth/me";
import { sniffImageType } from "@/lib/photo-validate";
import { findTwin } from "@/lib/plan/server";
import type { SavedTwin } from "@/lib/plan/types";
import { isPlate } from "@/lib/plates";
import { createAdminClient, PHOTO_BUCKET, photosEnabled } from "@/lib/supabase";
import { getPost, viewer } from "./server";
import { COMMENT_MAX, type PostComment } from "./types";

type Result = { error?: string };
const SIGN_IN = { error: "Sign in first." };
const GONE = { error: "That meal isn’t here anymore." };
const id = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;

/** Someone can be followed once they've joined. No approval (Ellie, Dec 27). */
export async function follow(personId: number, on: boolean): Promise<Result> {
  const me = await viewer();
  if (me === null) return SIGN_IN;
  if (!id(personId) || personId === me) return { error: "You can’t follow that person." };
  if (on) {
    const [them] = await db.select({ id: people.id }).from(people).where(and(eq(people.id, personId), isNotNull(people.joinedAt)));
    if (!them) return { error: "You can’t follow that person." };
    await db.insert(follows).values({ followerId: me, followedId: personId }).onConflictDoNothing();
  } else await db.delete(follows).where(and(eq(follows.followerId, me), eq(follows.followedId, personId)));
  revalidatePath("/friends", "layout");
  return {};
}

/** A meal that was really made. Planned and skipped ones can't be reached by their number. */
async function wasMade(mealId: number): Promise<boolean> {
  if (!id(mealId)) return false;
  const [meal] = await db.select({ id: planMeals.id }).from(planMeals).where(and(eq(planMeals.id, mealId), eq(planMeals.status, "done")));
  return !!meal;
}

export async function like(mealId: number, on: boolean): Promise<Result> {
  const me = await viewer();
  if (me === null) return SIGN_IN;
  if (!(await wasMade(mealId))) return GONE;
  if (on) await db.insert(mealLikes).values({ mealId, personId: me }).onConflictDoNothing();
  else await db.delete(mealLikes).where(and(eq(mealLikes.mealId, mealId), eq(mealLikes.personId, me)));
  revalidatePath("/friends", "layout");
  return {};
}

/** What's been said about a meal, for the sheet that opens over the feed. */
export async function loadComments(mealId: number): Promise<PostComment[] | null> {
  return (await getPost(mealId))?.comments ?? null;
}

export async function comment(mealId: number, text: string): Promise<Result & { comments?: PostComment[] }> {
  const me = await viewer();
  if (me === null) return SIGN_IN;
  const body = String(text ?? "").trim();
  if (!body) return { error: "Write something first." };
  if (body.length > COMMENT_MAX) return { error: `Keep it under ${COMMENT_MAX} characters.` };
  if (!(await wasMade(mealId))) return GONE;
  await db.insert(mealComments).values({ mealId, personId: me, body });
  revalidatePath("/friends", "layout");
  return { comments: (await loadComments(mealId)) ?? [] };
}

/** Your own comment anywhere, or anyone's on a meal of yours. */
export async function deleteComment(commentId: number): Promise<Result> {
  const me = await viewer();
  if (me === null) return SIGN_IN;
  if (!id(commentId)) return {};
  await db
    .delete(mealComments)
    .where(and(eq(mealComments.id, commentId), or(eq(mealComments.personId, me), inArray(mealComments.mealId, db.select({ id: planMeals.id }).from(planMeals).where(mealOf(me))))));
  revalidatePath("/friends", "layout");
  return {};
}

/** 200 KB is far more than a small round photo needs. */
const FACE_MAX = 200 * 1024;

/** The photo and plate others see. Leave either out to keep it; null takes it away. */
export async function saveFace(change: { photo?: string | null; plate?: string | null }): Promise<Result> {
  const me = await viewer();
  if (me === null) return SIGN_IN;
  const set: { photo?: string | null; plate?: string | null } = {};
  if (change.plate !== undefined) set.plate = isPlate(change.plate) ? change.plate : null;
  if (change.photo === null) set.photo = null;
  else if (change.photo !== undefined) {
    const base64 = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(String(change.photo))?.[1];
    const bytes = base64 ? Buffer.from(base64, "base64") : null;
    if (!bytes || !["image/jpeg", "image/png", "image/webp"].includes(sniffImageType(bytes) ?? "")) return { error: "That photo couldn’t be saved. Try another one." };
    if (bytes.length > FACE_MAX) return { error: "That photo is too big." };
    set.photo = bytes.toString("base64");
  }
  if (!Object.keys(set).length) return {};
  await db
    .insert(faces)
    .values({ personId: me, ...set })
    .onConflictDoUpdate({ target: faces.personId, set: { ...set, updatedAt: new Date() } });
  revalidatePath("/friends", "layout");
  return {};
}

/** Its own copy of a photo's file, so the recipe keeps its picture if the first owner deletes theirs. */
async function copyPhoto(recipeId: number, from: { storagePath: string }) {
  const storage = createAdminClient().storage.from(PHOTO_BUCKET);
  const path = `recipes/${recipeId}/${randomUUID()}.${from.storagePath.split(".").pop() ?? "jpg"}`;
  const { error } = await storage.copy(from.storagePath, path);
  if (error) throw error;
  await db.insert(photos).values({ recipeId, storagePath: path, url: storage.getPublicUrl(path).data.publicUrl, isCover: true });
}

/**
 * A copy of someone's recipe to keep and change. The same one twice is the copy you already have, and one that looks like a
 * recipe of yours says so first, the way adding any recipe does. Notes stay with whoever wrote them.
 */
export async function saveCopy(recipeId: number, anyway = false): Promise<Result & { id?: number; twin?: SavedTwin }> {
  const me = await viewer();
  if (me === null) return SIGN_IN;
  if (!id(recipeId)) return { error: "That recipe isn’t here anymore." };
  const [r] = await db
    .select({
      ownerId: recipes.ownerId, title: recipes.title, imageUrl: recipes.imageUrl, sourceUrl: recipes.sourceUrl, sourceName: recipes.sourceName, servings: recipes.servings,
      prepMinutes: recipes.prepMinutes, cookMinutes: recipes.cookMinutes, tags: recipes.tags, method: recipes.method, mealPeriods: recipes.mealPeriods,
      photoFocusX: recipes.photoFocusX, photoFocusY: recipes.photoFocusY, photoZoom: recipes.photoZoom, plate: recipes.plate,
      calories: recipes.calories, proteinG: recipes.proteinG, carbsG: recipes.carbsG, fatG: recipes.fatG, fiberG: recipes.fiberG, sugarG: recipes.sugarG, sodiumMg: recipes.sodiumMg, nutritionSource: recipes.nutritionSource,
    })
    .from(recipes)
    .innerJoin(people, eq(recipes.ownerId, people.id))
    .where(and(eq(recipes.id, recipeId), isNotNull(people.joinedAt)));
  if (!r) return { error: "That recipe isn’t here anymore." };
  if (r.ownerId === me) return { id: recipeId };
  const copyOf = () => db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.ownerId, me), eq(recipes.forkedFromId, recipeId))).limit(1);
  const [had] = await copyOf();
  if (had) return { id: had.id };
  if (!anyway) {
    const twin = await findTwin(r.title, r.sourceUrl);
    if (twin) return { twin };
  }

  let mealPeriods = r.mealPeriods;
  if (!mealPeriods.length) {
    // One that came from a plan isn't sorted. Without a meal it would never show on the Recipes page.
    const [last] = await db.select({ period: planMeals.period }).from(planMeals).where(eq(planMeals.recipeId, recipeId)).orderBy(desc(planMeals.date), desc(planMeals.id)).limit(1);
    mealPeriods = [last?.period === "breakfast" ? "breakfast" : last?.period === "snack" || last?.period === "dessert" ? "snack" : "main"];
  }
  const [lines, [photo]] = await Promise.all([
    db
      .select({
        position: ingredients.position, raw: ingredients.raw, quantity: ingredients.quantity, unit: ingredients.unit, name: ingredients.name, note: ingredients.note, section: ingredients.section, slot: ingredients.slot, selected: ingredients.selected,
        caloriesOverride: ingredients.caloriesOverride, proteinOverride: ingredients.proteinOverride, carbsOverride: ingredients.carbsOverride, fatOverride: ingredients.fatOverride, fiberOverride: ingredients.fiberOverride, sugarOverride: ingredients.sugarOverride,
      })
      .from(ingredients)
      .where(eq(ingredients.recipeId, recipeId))
      .orderBy(asc(ingredients.position), asc(ingredients.id)),
    db.select({ storagePath: photos.storagePath, url: photos.url }).from(photos).where(eq(photos.recipeId, recipeId)).orderBy(desc(photos.isCover), asc(photos.position), asc(photos.id)).limit(1),
  ]);

  const made = await db.transaction(async (tx) => {
    // Two taps at once make one copy.
    await tx.select({ id: people.id }).from(people).where(eq(people.id, me)).for("update");
    const [again] = await tx.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.ownerId, me), eq(recipes.forkedFromId, recipeId))).limit(1);
    if (again) return { id: again.id, fresh: false };
    const [copy] = await tx.insert(recipes).values({ ...r, ownerId: me, mealPeriods, tags: r.tags.filter((t) => t !== "meal plan"), forkedFromId: recipeId }).returning({ id: recipes.id });
    if (lines.length) await tx.insert(ingredients).values(lines.map((l) => ({ ...l, recipeId: copy.id })));
    return { id: copy.id, fresh: true };
  });
  if (made.fresh && photo && photosEnabled()) {
    // The recipe is saved either way; without its photo it shows the fig.
    await copyPhoto(made.id, photo).catch((e) => console.error(`copy ${made.id} has no photo`, e));
  }
  revalidatePath("/");
  revalidatePath("/friends", "layout");
  return { id: made.id };
}
