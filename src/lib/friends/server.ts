/**
 * What people on Figg see of each other (server only).
 *
 * Two rules hold here. Every read starts from `viewer()`, so with accounts off, or nobody signed in, it answers null before it
 * touches a table. And every column is named: nothing is spread from a whole row, because meals and recipes carry private notes.
 */
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, ne, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { faces, follows, ingredients, mealComments, mealLikes, people, photos, planMeals, planWeeks, recipes } from "@/db/schema";
import { signedIn } from "@/lib/auth/me";
import type { PlanPeriod } from "@/lib/plan/types";
import { isPlate } from "@/lib/plates";
import { readFig } from "@/lib/profile-fig";
import type { FoundPerson, Person, Post, PostComment, Profile, SharedMeal, SharedRecipe } from "./types";

export const viewer = async (): Promise<number | null> => (await signedIn())?.id ?? null;

/** Someone invited who never came has no profile. */
const here = isNotNull(people.joinedAt);
const made = eq(planMeals.status, "done");

const personColumns = { id: people.id, name: people.name, fig: faces.fig, plate: faces.plate };
type PersonRow = { id: number; name: string | null; fig: string | null; plate: string | null };
const asPerson = (r: PersonRow): Person => ({ id: r.id, name: r.name ?? "Someone on Figg", fig: readFig(r.fig), plate: isPlate(r.plate) ? r.plate : null });

/** Meals people have made, newest first, each with who made it. */
async function madeMeals(where: SQL | undefined, limit: number): Promise<{ meal: SharedMeal; person: Person }[]> {
  const rows = await db
    .select({
      mealId: planMeals.id, recipeId: planMeals.recipeId, title: planMeals.title, date: planMeals.date, period: planMeals.period, rating: planMeals.rating,
      imageUrl: recipes.imageUrl, plate: recipes.plate, x: recipes.photoFocusX, y: recipes.photoFocusY, zoom: recipes.photoZoom,
      person: personColumns,
    })
    .from(planMeals)
    .innerJoin(planWeeks, eq(planMeals.weekId, planWeeks.id))
    .innerJoin(recipes, eq(planMeals.recipeId, recipes.id))
    .innerJoin(people, eq(planWeeks.ownerId, people.id))
    .leftJoin(faces, eq(faces.personId, people.id))
    .where(and(made, here, where))
    .orderBy(desc(planMeals.date), desc(planMeals.position), desc(planMeals.id))
    .limit(limit);
  if (!rows.length) return [];

  const shots = await db
    .select({ id: photos.id, recipeId: photos.recipeId, mealId: photos.planMealId, url: photos.url })
    .from(photos)
    .where(inArray(photos.recipeId, [...new Set(rows.map((r) => r.recipeId))]))
    .orderBy(desc(photos.isCover), asc(photos.position), asc(photos.id));
  const cover = new Map<number, string>();
  const own = new Map<number, string>();
  for (const s of shots) if (!cover.has(s.recipeId)) cover.set(s.recipeId, s.url);
  // A photo changed later is added after the first one, so the last one wins.
  for (const s of [...shots].sort((a, b) => a.id - b.id)) if (s.mealId !== null) own.set(s.mealId, s.url);

  return rows.map(({ person, imageUrl, x, y, zoom, period, ...r }) => {
    const main = cover.get(r.recipeId) ?? imageUrl;
    const photoUrl = own.get(r.mealId) ?? main;
    // Where the photo's circle sits was set on the recipe's main photo and means nothing on another.
    return { person: asPerson(person), meal: { ...r, period: period as PlanPeriod, photoUrl, crop: photoUrl === main ? { x, y, zoom } : null } };
  });
}

async function asPosts(me: number, rows: { meal: SharedMeal; person: Person }[]): Promise<Post[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.meal.mealId);
  const recipeIds = [...new Set(rows.map((r) => r.meal.recipeId))];
  const [likes, mine, comments, copies] = await Promise.all([
    db.select({ id: mealLikes.mealId, n: count() }).from(mealLikes).where(inArray(mealLikes.mealId, ids)).groupBy(mealLikes.mealId),
    db.select({ id: mealLikes.mealId }).from(mealLikes).where(and(inArray(mealLikes.mealId, ids), eq(mealLikes.personId, me))),
    db.select({ id: mealComments.mealId, n: count() }).from(mealComments).where(inArray(mealComments.mealId, ids)).groupBy(mealComments.mealId),
    db.select({ id: recipes.forkedFromId }).from(recipes).where(and(eq(recipes.ownerId, me), inArray(recipes.forkedFromId, recipeIds))),
  ]);
  const likesOf = new Map(likes.map((l) => [l.id, l.n]));
  const commentsOf = new Map(comments.map((c) => [c.id, c.n]));
  const liked = new Set(mine.map((l) => l.id));
  const copied = new Set(copies.map((c) => c.id));
  return rows.map(({ meal, person }) => ({
    ...meal,
    person,
    mine: person.id === me,
    likes: likesOf.get(meal.mealId) ?? 0,
    liked: liked.has(meal.mealId),
    comments: commentsOf.get(meal.mealId) ?? 0,
    saved: person.id === me || copied.has(meal.recipeId),
  }));
}

/**
 * What the people you follow have made, and what you have, so you see what's said about yours. Null when there are no
 * accounts; `following: false` when you follow nobody yet.
 */
export async function getFeed(limit = 30): Promise<{ following: boolean; posts: Post[]; more: boolean } | null> {
  const me = await viewer();
  if (me === null) return null;
  const theirs = (await db.select({ id: follows.followedId }).from(follows).where(eq(follows.followerId, me))).map((f) => f.id);
  if (!theirs.length) return { following: false, posts: [], more: false };
  const take = Math.min(300, Math.max(1, Math.floor(limit) || 30));
  const rows = await madeMeals(inArray(planWeeks.ownerId, [me, ...theirs]), take + 1);
  return { following: true, posts: await asPosts(me, rows.slice(0, take)), more: rows.length > take };
}

export async function getPost(mealId: number): Promise<{ post: Post; comments: PostComment[] } | null> {
  const me = await viewer();
  if (me === null || !Number.isInteger(mealId)) return null;
  const [post] = await asPosts(me, await madeMeals(eq(planMeals.id, mealId), 1));
  if (!post) return null;
  const rows = await db
    .select({ id: mealComments.id, body: mealComments.body, at: mealComments.createdAt, person: personColumns })
    .from(mealComments)
    .innerJoin(people, eq(mealComments.personId, people.id))
    .leftJoin(faces, eq(faces.personId, people.id))
    .where(eq(mealComments.mealId, mealId))
    .orderBy(asc(mealComments.id));
  return { post, comments: rows.map((c) => ({ id: c.id, body: c.body, at: c.at.toISOString(), person: asPerson(c.person), canDelete: post.mine || c.person.id === me })) };
}

/** Someone's profile: the meals they've made, and their stars. */
export async function getProfile(id: number): Promise<Profile | null> {
  const me = await viewer();
  if (me === null || !Number.isInteger(id)) return null;
  const [row] = await db.select(personColumns).from(people).leftJoin(faces, eq(faces.personId, people.id)).where(and(eq(people.id, id), here));
  if (!row) return null;
  const [following, meals] = await Promise.all([
    db.select({ id: follows.followedId }).from(follows).where(and(eq(follows.followerId, me), eq(follows.followedId, id))),
    madeMeals(eq(planWeeks.ownerId, id), 1000),
  ]);
  return { person: asPerson(row), mine: id === me, following: following.length > 0, meals: meals.map((m) => m.meal) };
}

/** People to follow, by name. Emails and unanswered invites are never searched or shown. */
export async function findPeople(query = ""): Promise<FoundPerson[] | null> {
  const me = await viewer();
  if (me === null) return null;
  const q = query.replace(/\s+/g, " ").trim().slice(0, 40);
  const rows = await db
    .select(personColumns)
    .from(people)
    .leftJoin(faces, eq(faces.personId, people.id))
    .where(and(here, ne(people.id, me), isNotNull(people.name), q ? ilike(people.name, `%${q.replace(/[\\%_]/g, "\\$&")}%`) : undefined))
    .orderBy(asc(people.name), asc(people.id))
    .limit(50);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [following, meals] = await Promise.all([
    db.select({ id: follows.followedId }).from(follows).where(and(eq(follows.followerId, me), inArray(follows.followedId, ids))),
    db.select({ id: planWeeks.ownerId, n: count() }).from(planMeals).innerJoin(planWeeks, eq(planMeals.weekId, planWeeks.id)).where(and(made, inArray(planWeeks.ownerId, ids))).groupBy(planWeeks.ownerId),
  ]);
  const followed = new Set(following.map((f) => f.id));
  const mealsOf = new Map(meals.map((m) => [m.id, m.n]));
  return rows.map((r) => ({ ...asPerson(r), meals: mealsOf.get(r.id) ?? 0, following: followed.has(r.id) }));
}

/** Any recipe on Figg, to look at (Ellie, Dec 27: "all the recipes should be public"). Its notes stay with whoever wrote them. */
export async function getSharedRecipe(id: number): Promise<SharedRecipe | null> {
  const me = await viewer();
  if (me === null || !Number.isInteger(id)) return null;
  const [r] = await db
    .select({
      id: recipes.id, title: recipes.title, servings: recipes.servings, prepMinutes: recipes.prepMinutes, cookMinutes: recipes.cookMinutes, steps: recipes.method,
      sourceName: recipes.sourceName, sourceUrl: recipes.sourceUrl, imageUrl: recipes.imageUrl, plate: recipes.plate, x: recipes.photoFocusX, y: recipes.photoFocusY, zoom: recipes.photoZoom,
      owner: personColumns,
    })
    .from(recipes)
    .innerJoin(people, eq(recipes.ownerId, people.id))
    .leftJoin(faces, eq(faces.personId, people.id))
    .where(and(eq(recipes.id, id), here));
  if (!r) return null;
  const [lines, [photo], [copy]] = await Promise.all([
    db
      .select({ id: ingredients.id, raw: ingredients.raw, name: ingredients.name, quantity: ingredients.quantity, unit: ingredients.unit, slot: ingredients.slot, selected: ingredients.selected })
      .from(ingredients)
      .where(eq(ingredients.recipeId, id))
      .orderBy(asc(ingredients.position), asc(ingredients.id)),
    db.select({ url: photos.url }).from(photos).where(eq(photos.recipeId, id)).orderBy(desc(photos.isCover), asc(photos.position), asc(photos.id)).limit(1),
    db.select({ id: recipes.id }).from(recipes).where(and(eq(recipes.ownerId, me), eq(recipes.forkedFromId, id))).limit(1),
  ]);
  const { owner, imageUrl, x, y, zoom, ...rest } = r;
  return { ...rest, owner: asPerson(owner), mine: owner.id === me, copyId: copy?.id ?? null, photoUrl: photo?.url ?? imageUrl, crop: { x, y, zoom }, ingredients: lines };
}

/** The viewer's own fig and plate as others see them, to tell whether this phone's have changed since. */
export async function getMyFace(): Promise<{ fig: string | null; plate: string | null } | null> {
  const me = await viewer();
  if (me === null) return null;
  const [row] = await db.select({ fig: faces.fig, plate: faces.plate }).from(faces).where(eq(faces.personId, me));
  return row ?? { fig: null, plate: null };
}
