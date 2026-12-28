/**
 * Friends: three people on Figg and one invited who never came. What each may see and do, and above all what they may not:
 * private notes and emails are planted in every place one could leak from. Runs only against the throwaway `recipes_two`
 * database, like accounts-db.test.ts, and not at the same time as it.
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const enabled = /recipes_two\b/.test(process.env.DATABASE_URL ?? "");
const t = enabled ? test : test.skip;

const jar = new Map<string, string>();
const later: Promise<unknown>[] = [];
if (enabled) {
  process.env.ACCOUNTS = "on";
  process.env.SIGN_IN_TEST_CODE = "123456";
  const require = createRequire(import.meta.url);
  const patch = (id: string, over: object) => void Object.assign(require(id), over);
  patch("next/headers", {
    cookies: async () => ({
      get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k)! } : undefined),
      set: (k: string, v: string) => void jar.set(k, v),
      delete: (k: string) => void jar.delete(k),
    }),
  });
  patch("next/cache", { revalidatePath: () => {} });
  patch("next/server", { after: (f: () => Promise<unknown>) => void later.push(f()) });
}

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- whole modules, called by name
let db: Any, sql: Any, auth: Any, actions: Any, server: Any, friends: Any, faceRoute: Any, queries: Any;
const COOKIE = "figg_session";
type Who = "ana" | "ben" | "cat";
const session = {} as Record<Who, string>;
const idOf: Record<Who | "dee", number> = { ana: 1, ben: 2, cat: 3, dee: 4 };
const as = (who: Who | null) => (who ? void jar.set(COOKIE, session[who]) : void jar.delete(COOKIE));
const rows = async (q: string): Promise<Any[]> => [...(await db.execute(sql.raw(q)))];
const one = async (q: string) => Object.values((await rows(q))[0])[0] as Any;

/** Anything carrying this must never reach anyone but its owner. */
const SECRET = /SECRET|@example\.com/;
const FRIEND_TABLES = ["follows", "meal_likes", "meal_comments", "faces"];
const allRows = async (names: string[]) => Object.fromEntries(await Promise.all(names.map(async (n) => [n, (await rows(`select to_jsonb(x) as row from ${n} x`)).map((r) => JSON.stringify(r.row)).sort()])));

const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(60).fill(7)]).toString("base64")}`;
type Theirs = { recipe: number; never: number; done: number; queued: number; skipped: number };
const has = {} as Record<Who, Theirs>;

async function setUp(who: Who) {
  as(who);
  const recipe = await actions.saveRecipe({ title: `${who} soup`, servings: 2, ingredientLines: [`200 g ${who}bean`, "1 cup oat"], method: `${who} step`, notes: "SECRET recipe note", mealPeriods: ["main"] });
  const never = await actions.saveRecipe({ title: `${who} pie`, servings: 2, ingredientLines: ["100 g flour"], mealPeriods: ["main"] });
  await rows(`update recipes set adaptation_note = 'SECRET adaptation', description = 'SECRET description' where owner_id = ${idOf[who]}`);
  await rows(`insert into photos (recipe_id, storage_path, url, caption, is_cover) values (${recipe}, '${who}/1.jpg', 'https://x.test/${who}.jpg', 'SECRET caption', true)`);
  const week = await one(`insert into plan_weeks (owner_id, week_of, raw, notes, targets) values (${idOf[who]}, '2026-12-14', 'SECRET raw', 'SECRET week note', '{"calories": 1234567}') returning id`);
  const meal = (date: string, status: string, rating: string) =>
    one(`insert into plan_meals (week_id, recipe_id, plan_key, date, period, title, status, rating, note, calories) values (${week}, ${recipe}, 'k', '${date}', 'dinner', '${who} soup', '${status}', ${rating}, 'SECRET meal note', 1234567) returning id`);
  has[who] = { recipe, never, done: await meal("2026-12-15", "done", "4"), queued: await meal("2026-12-16", "queued", "null"), skipped: await meal("2026-12-14", "skipped", "null") };
}

before(async () => {
  if (!enabled) return;
  ({ db } = await import("@/db"));
  ({ sql } = await import("drizzle-orm"));
  auth = await import("@/lib/auth/actions");
  actions = await import("@/lib/actions");
  queries = await import("@/lib/queries");
  server = await import("@/lib/friends/server");
  friends = await import("@/lib/friends/actions");
  faceRoute = await import("@/app/api/faces/[id]/route");
  await db.execute(sql.raw("set client_min_messages = warning; truncate table people, sessions, ai_use restart identity cascade"));
  await db.execute(sql.raw("update people set email = 'ana@example.com', name = 'Ana Lopez' where id = 1"));
  for (const who of ["ana", "ben", "cat"] as const) {
    if (who !== "ana") {
      as("ana");
      assert.deepEqual(await auth.invite(`${who}@example.com`), {});
    }
    jar.clear();
    await auth.sendCode(`${who}@example.com`);
    await auth.signIn(`${who}@example.com`, "123456");
    session[who] = jar.get(COOKIE)!;
  }
  as("ana");
  assert.deepEqual(await auth.invite("dee@example.com"), {});
  await rows("update people set name = 'Ben 100% Shah' where id = 2; ");
  await rows("update people set name = 'Cat_Reid' where id = 3");
  await rows("update people set name = 'Dee Pending' where id = 4");
  for (const who of ["ana", "ben", "cat"] as const) await setUp(who);
});

const READS: Record<string, () => Promise<unknown>> = {
  viewer: () => server.viewer(),
  getFeed: () => server.getFeed(),
  getPost: () => server.getPost(has.ana.done),
  getProfile: () => server.getProfile(1),
  findPeople: () => server.findPeople(""),
  getSharedRecipe: () => server.getSharedRecipe(has.ana.recipe),
  getFacePhoto: () => server.getFacePhoto(1),
};
const CALLS: Record<string, () => Promise<Any>> = {
  follow: () => friends.follow(1, true),
  like: () => friends.like(has.ana.done, true),
  loadComments: () => friends.loadComments(has.ana.done),
  comment: () => friends.comment(has.ana.done, "hello"),
  deleteComment: () => friends.deleteComment(1),
  saveFace: () => friends.saveFace({ plate: "vine", photo: JPEG }),
  saveCopy: () => friends.saveCopy(has.ana.recipe),
};

t("every read and action is in this file, so a new one can't be forgotten", () => {
  const functions = (mod: Any) => Object.keys(mod).filter((k) => typeof mod[k] === "function" && k !== "default").sort();
  assert.deepEqual(functions(server), Object.keys(READS).sort());
  assert.deepEqual(functions(friends), Object.keys(CALLS).sort());
});

t("signed out, or with accounts off: nothing is read, nothing is saved, and the tables aren't even touched", async () => {
  // Gone altogether, the way the live database is until the migration runs.
  for (const name of FRIEND_TABLES) await rows(`alter table ${name} rename to ${name}_away`);
  const count = await one("select count(*)::int from recipes");
  try {
    for (const accounts of ["on", ""]) {
      process.env.ACCOUNTS = accounts;
      as(accounts ? null : "ben");
      for (const [name, read] of Object.entries(READS)) assert.equal(await read(), null, `${name} answered with accounts "${accounts}"`);
      for (const [name, call] of Object.entries(CALLS)) {
        const out = await call();
        assert.ok(out === null || out.error, `${name} did something with accounts "${accounts}"`);
      }
      const face = await faceRoute.GET(new Request("http://x.test"), { params: Promise.resolve({ id: "1" }) });
      assert.equal(face.status, 404);
    }
  } finally {
    process.env.ACCOUNTS = "on";
    for (const name of FRIEND_TABLES) await rows(`alter table ${name}_away rename to ${name}`);
  }
  assert.equal(await one("select count(*)::int from recipes"), count);
  assert.deepEqual(await allRows(FRIEND_TABLES), Object.fromEntries(FRIEND_TABLES.map((n) => [n, []])));
});

t("following: one tap, no approval, once each, and never yourself or someone who hasn't joined", async () => {
  as("ben");
  assert.deepEqual(await server.getFeed(), { following: false, posts: [], more: false });
  assert.deepEqual(await friends.follow(1, true), {});
  assert.deepEqual(await friends.follow(1, true), {});
  for (const bad of [2, 4, 999, -1, 1.5, "1" as Any, null as Any]) assert.ok((await friends.follow(bad, true)).error, `followed ${bad}`);
  assert.equal(await one("select count(*)::int from follows"), 1);
  const feed = await server.getFeed();
  assert.equal(feed.following, true);
  assert.deepEqual(feed.posts.map((p: Any) => [p.person.name, p.title, p.rating, p.mine]).sort(), [["Ana Lopez", "ana soup", 4, false], ["Ben 100% Shah", "ben soup", 4, true]]);
  assert.equal((await server.getProfile(1)).following, true);
  // It goes one way: Ana isn't shown Ben's.
  as("ana");
  assert.equal((await server.getFeed()).following, false);
  as("ben");
  await friends.follow(1, false);
  assert.equal((await server.getFeed()).following, false);
  await friends.follow(1, true);
});

t("only meals that were made are shown, and undoing one takes it away", async () => {
  as("ben");
  const seen = async () => (await server.getProfile(1)).meals.map((m: Any) => m.mealId);
  assert.deepEqual(await seen(), [has.ana.done]);
  for (const hidden of [has.ana.queued, has.ana.skipped]) {
    assert.equal(await server.getPost(hidden), null);
    assert.ok((await friends.like(hidden, true)).error);
    assert.ok((await friends.comment(hidden, "hi")).error);
  }
  await friends.like(has.ana.done, true);
  await rows(`update plan_meals set status = 'queued' where id = ${has.ana.done}`);
  assert.deepEqual(await seen(), []);
  assert.equal((await server.getFeed()).posts.some((p: Any) => !p.mine), false);
  assert.equal(await server.getPost(has.ana.done), null);
  assert.equal(await friends.loadComments(has.ana.done), null);
  assert.equal((await server.findPeople("ana"))[0].meals, 0);
  await rows(`update plan_meals set status = 'done' where id = ${has.ana.done}`);
  await friends.like(has.ana.done, false);
});

t("likes: one each, yours to take back, and counted for everyone", async () => {
  as("ben");
  await Promise.all([1, 2, 3].map(() => friends.like(has.ana.done, true)));
  as("cat");
  await friends.like(has.ana.done, true);
  await friends.like(has.ana.done, false);
  const { post } = await server.getPost(has.ana.done);
  assert.deepEqual([post.likes, post.liked], [1, false]);
  as("ben");
  assert.deepEqual((({ likes, liked }: Any) => [likes, liked])((await server.getPost(has.ana.done)).post), [1, true]);
});

t("comments: deleted by whoever wrote them or whose meal it is, and by nobody else", async () => {
  as("ben");
  assert.ok((await friends.comment(has.ana.done, "   ")).error);
  assert.ok((await friends.comment(has.ana.done, "x".repeat(501))).error);
  const { comments } = await friends.comment(has.ana.done, "  Looks <b>great</b>  ");
  assert.deepEqual(comments.map((c: Any) => [c.person.name, c.body, c.canDelete]), [["Ben 100% Shah", "Looks <b>great</b>", true]]);
  const bens = comments[0].id;
  as("cat");
  assert.equal((await friends.loadComments(has.ana.done))[0].canDelete, false);
  await friends.deleteComment(bens);
  assert.equal(await one("select count(*)::int from meal_comments"), 1, "Cat can't delete Ben's");
  const cats = (await friends.comment(has.ana.done, "Agreed")).comments.at(-1).id;
  await friends.deleteComment(cats);
  assert.equal(await one("select count(*)::int from meal_comments"), 1, "Cat can delete Cat's own");
  as("ana");
  assert.equal((await server.getPost(has.ana.done)).comments[0].canDelete, true);
  await friends.deleteComment(bens);
  assert.equal(await one("select count(*)::int from meal_comments"), 0, "Ana can delete any on Ana's meal");
});

t("finding people: by name only, never by email, and never someone who hasn't joined", async () => {
  as("cat");
  const names = async (q: string) => (await server.findPeople(q)).map((p: Any) => p.name);
  assert.deepEqual(await names(""), ["Ana Lopez", "Ben 100% Shah"]);
  assert.deepEqual(await names("  lop "), ["Ana Lopez"]);
  assert.deepEqual(await names("0%"), ["Ben 100% Shah"]);
  for (const q of ["%lo%", "_na", "example", "ana@example.com", "Dee", "cat", "\\"]) assert.deepEqual(await names(q), [], q);
  assert.equal(await server.getProfile(4), null);
  as("ben");
  assert.deepEqual(await names("cat_"), ["Cat_Reid"]);
});

t("photos: checked, served only to signed-in people, and changed only by their owner", async () => {
  as("ben");
  const svg = `data:image/svg+xml;base64,${Buffer.from("<svg onload=alert(1)>").toString("base64")}`;
  const lying = `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`;
  const huge = `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300_000)]).toString("base64")}`;
  for (const bad of [svg, lying, huge, "https://x.test/a.jpg", ""]) assert.ok((await friends.saveFace({ photo: bad })).error, bad.slice(0, 40));
  assert.deepEqual(await friends.saveFace({ photo: JPEG, plate: "vine" }), {});
  await friends.saveFace({ plate: "not a plate" });
  assert.deepEqual((await rows("select person_id, plate, photo is not null as photo from faces")).map((r) => ({ ...r })), [{ person_id: 2, plate: null, photo: true }]);
  await friends.saveFace({ plate: "daisies" });
  as("cat");
  const { person } = await server.getProfile(2);
  assert.equal(person.plate, "daisies");
  assert.match(person.photo, /^\/api\/faces\/2\?v=\d+$/);
  const get = () => faceRoute.GET(new Request("http://x.test"), { params: Promise.resolve({ id: "2" }) });
  const res = await get();
  assert.deepEqual([res.status, res.headers.get("content-type"), res.headers.get("x-content-type-options")], [200, "image/jpeg", "nosniff"]);
  assert.match(res.headers.get("cache-control"), /private/);
  as(null);
  assert.equal((await get()).status, 404);
  as("ben");
  await friends.saveFace({ photo: null });
  as("cat");
  assert.equal((await server.getProfile(2)).person.photo, null);
});

t("any recipe can be opened, without its notes", async () => {
  as("cat");
  const seen = await server.getSharedRecipe(has.ana.never);
  assert.equal(seen.title, "ana pie");
  const soup = await server.getSharedRecipe(has.ana.recipe);
  assert.deepEqual([soup.owner.name, soup.mine, soup.steps, soup.photoUrl, soup.ingredients.length], ["Ana Lopez", false, "ana step", "https://x.test/ana.jpg", 2]);
  // The app's own ways in still belong to the owner.
  assert.equal((await queries.getRecipe(has.ana.recipe)) ?? null, null);
  for (const bad of [0, 99999, NaN, "1" as Any]) assert.equal(await server.getSharedRecipe(bad), null);
});

t("no note, email, target or plan of anyone's is in anything another person can read", async () => {
  as("ben");
  await friends.comment(has.ana.done, "Nice");
  const seen = JSON.stringify([
    await server.getFeed(), await server.getPost(has.ana.done), await server.getProfile(1), await server.getProfile(3), await server.findPeople(""),
    await server.getSharedRecipe(has.ana.recipe), await friends.loadComments(has.ana.done),
  ]);
  assert.match(seen, /ana soup/);
  assert.doesNotMatch(seen, SECRET);
  assert.doesNotMatch(seen, /1234567/);
});

t("saving a copy: theirs is untouched, yours is yours, without the notes, and only once", async () => {
  as("ben");
  const anas = () => rows("select to_jsonb(r) as r, (select jsonb_agg(to_jsonb(i) order by i.id) from ingredients i where i.recipe_id = r.id) as i from recipes r where owner_id = 1 order by id");
  const was = JSON.stringify(await anas());
  assert.equal((await server.getPost(has.ana.done)).post.saved, false);
  const [a, b, c] = await Promise.all([1, 2, 3].map(() => friends.saveCopy(has.ana.recipe)));
  assert.ok(a.id && a.id !== has.ana.recipe);
  assert.deepEqual([b.id, c.id], [a.id, a.id], "three taps at once make one copy");
  assert.deepEqual(await friends.saveCopy(has.ana.recipe), { id: a.id });
  assert.equal(JSON.stringify(await anas()), was);
  const copy = await queries.getRecipe(a.id);
  assert.deepEqual([copy.title, copy.ownerId, copy.notes, copy.adaptationNote, copy.method], ["ana soup", 2, null, null, "ana step"]);
  assert.deepEqual(copy.ingredients.map((i: Any) => i.raw), ["200 g anabean", "1 cup oat"]);
  assert.doesNotMatch(JSON.stringify(copy), SECRET);
  assert.equal((await server.getPost(has.ana.done)).post.saved, true);
  assert.equal((await server.getSharedRecipe(has.ana.recipe)).copyId, a.id);
  // Changing the copy changes only the copy.
  await actions.updateRecipeField(a.id, "title", "ben's version");
  await actions.removeIngredient(copy.ingredients[0].id, a.id);
  assert.equal(JSON.stringify(await anas()), was);
  // Your own is just your own.
  assert.deepEqual(await friends.saveCopy(has.ben.recipe), { id: has.ben.recipe });
});

t("saving one that looks like yours says so first", async () => {
  as("cat");
  await actions.saveRecipe({ title: "Ana Pie", servings: 1, ingredientLines: ["1 egg"], mealPeriods: ["main"] });
  const count = () => one("select count(*)::int from recipes where owner_id = 3");
  const n = await count();
  const { twin, id } = await friends.saveCopy(has.ana.never);
  assert.deepEqual([twin.title, id, await count()], ["Ana Pie", undefined, n]);
  assert.ok((await friends.saveCopy(has.ana.never, true)).id);
  assert.equal(await count(), n + 1);
});

t("a recipe that came from a plan is sorted into a meal, so the copy shows on the Recipes page", async () => {
  await rows(`update recipes set meal_periods = '{}', tags = '{"meal plan","quick"}' where id = ${has.ben.recipe}`);
  as("cat");
  const { id } = await friends.saveCopy(has.ben.recipe);
  const [r] = await rows(`select meal_periods, tags from recipes where id = ${id}`);
  assert.deepEqual([r.meal_periods, r.tags], [["main"], ["quick"]]);
});

t("deleting an account takes their follows, likes, comments and photo with it, and leaves copies of their recipes", async () => {
  as("ben");
  await friends.follow(3, true);
  await friends.like(has.cat.done, true);
  await friends.comment(has.cat.done, "From Ben");
  await friends.saveFace({ photo: JPEG });
  as("cat");
  await friends.follow(2, true);
  await friends.like(has.ben.done, true);
  const copy = await one(`select id from recipes where owner_id = 3 and forked_from_id = ${has.ben.recipe}`);
  as("ben");
  assert.deepEqual(await auth.deleteAccount(), {});
  assert.deepEqual(await allRows(FRIEND_TABLES), { follows: [], meal_likes: [], meal_comments: [], faces: [] });
  as("cat");
  assert.equal((await queries.getRecipe(copy)).title, "ben soup");
  assert.equal(await server.getProfile(2), null);
  await Promise.all(later);
});
