/** The order a recipe's photos are kept in. Runs only against the throwaway `recipes_d` database, like recipes-db.test.ts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { platePhotos } from "@/lib/recipe-photos";

const enabled = /recipes_d\b/.test(process.env.DATABASE_URL ?? "");
const t = enabled ? test : test.skip;

t("a new main photo takes the old one's place, and the plate keeps the merged photos but not the one it replaced", async () => {
  const [{ db }, { photos, recipes }, { eq }, { makeWayForCover }] = await Promise.all([import("@/db"), import("@/db/schema"), import("drizzle-orm"), import("@/lib/photo-order")]);
  const recipe = async (title: string) => (await db.insert(recipes).values({ ownerId: 1, title, servings: 2 }).returning())[0];
  const r = await recipe("Photos");
  const other = await recipe("Other photos");
  const add = (url: string, position: number, isCover: boolean, recipeId = r.id) => db.insert(photos).values({ recipeId, storagePath: url, url, position, isCover });
  const shown = async (id = r.id) => platePhotos(await db.select().from(photos).where(eq(photos.recipeId, id)), null);
  assert.equal(await makeWayForCover(r.id), null, "no photos yet");

  await add("main", 0, true);
  await add("merged", 1, false);
  await add("elsewhere", 0, true, other.id);
  for (const next of ["second", "third"]) {
    await add(next, (await makeWayForCover(r.id))!, true);
    assert.deepEqual(await shown(), [next, "merged"]);
  }
  const covers = (await db.select().from(photos).where(eq(photos.recipeId, r.id))).filter((p) => p.isCover);
  assert.deepEqual(covers.map((p) => p.url), ["third"]);
  assert.deepEqual(await shown(other.id), ["elsewhere"], "another recipe's is left alone");

  // None marked as the main one: the first was the one on the plate.
  await db.update(photos).set({ isCover: false }).where(eq(photos.recipeId, other.id));
  await add("later", 1, false, other.id);
  await add("new", (await makeWayForCover(other.id))!, true, other.id);
  assert.deepEqual(await shown(other.id), ["new", "later"]);
});
