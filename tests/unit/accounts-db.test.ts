/**
 * Two people, each with a week, recipes and lists. Every saved action, read and route is called by one of them with the
 * other's ids, and nothing of the other's may be shown or changed. Runs only against the throwaway `recipes_two` database:
 *
 *   source tests/sandbox/env.sh; $PG_BIN/createdb -h 127.0.0.1 -p 54329 -U sandbox recipes_two
 *   DATABASE_URL=postgres://sandbox@127.0.0.1:54329/recipes_two npx tsx tests/sandbox/migrate.mts
 *   DATABASE_URL=… npx tsx --test tests/unit/accounts-db.test.ts
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const enabled = /recipes_two\b/.test(process.env.DATABASE_URL ?? "");
const t = enabled ? test : test.skip;

// Next's request pieces, stood in for: a cookie jar per person, and nothing to refresh or run afterwards.
const jar = new Map<string, string>();
const later: Promise<unknown>[] = [];
if (enabled) {
  process.env.ACCOUNTS = "on";
  process.env.SIGN_IN_TEST_CODE = "123456";
  const require = createRequire(import.meta.url);
  const patch = (id: string, over: object) => {
    // In place, so whatever loads it later, by either kind of import, gets these.
    Object.assign(require(id), over);
  };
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
let db: Any, sql: Any, auth: Any, actions: Any, grocery: Any, sheet: Any, plan: Any, checkin: Any, weekNotes: Any, cook: Any;
let server: Any, notes: Any, cookServer: Any, queries: Any, photos: Any;

const COOKIE = "figg_session";
const session: Record<string, string> = {};
const as = (who: "ana" | "ben" | null) => (who ? void jar.set(COOKIE, session[who]) : void jar.delete(COOKIE));

const TABLES = ["recipes", "ingredients", "lists", "list_recipes", "photos", "cooks", "grocery_lists", "grocery_items", "plan_weeks", "plan_meals", "learned_ingredients", "week_notes"];
const rows = async (q: string): Promise<Any[]> => [...(await db.execute(sql.raw(q)))];
/** Every row there is, table by table. */
const everything = async () => Object.fromEntries(await Promise.all(TABLES.map(async (name) => [name, (await rows(`select to_jsonb(x) as row from ${name} x`)).map((r) => JSON.stringify(r.row)).sort()])));

type Theirs = { recipe: number; other: number; ingredient: Any; list: number; toMake: number; groceryList: number; autoList: number; item: number; photo: number; meals: number[]; week: number };
const has = {} as Record<"ana" | "ben", Theirs>;

const DAY = "2026-12-16";
function weekFor(who: string) {
  const macros = { calories: 400, protein_g: 30, carbs_g: 40, fat_g: 12, fiber_g: 6 };
  const meal = (id: string, period: string, title: string, rotation = false) => ({
    id, date: DAY, period, title: `${who} ${title}`, servings: 2, minutes: 20, rotation,
    ingredients: [{ item: `200 g ${who}bean`, swaps: [`200 g ${who}lentil`] }], steps: [`Cook the ${who}bean.`], macros,
    alternates: [{ title: `${who} alternate ${id}`, servings: 1, minutes: 5, ingredients: [`50 g ${who}oat`], steps: ["Stir."], macros }],
  });
  return JSON.stringify({
    format: "recipe-box/week@1", week_of: "2026-12-14", targets: { calories: 1900, protein_g: 140, fat_g: 60, fiber_g: 30 }, notes: `${who} notes`,
    meals: [meal("wed-lunch", "lunch", "salad"), meal("wed-snack", "snack", "toast"), meal("wed-dinner", "dinner", "stew", true)],
    groceries: [{ aisle: "Produce", item: `${who}bean`, amount: "1 kg" }],
  });
}

async function setUp(who: "ana" | "ben") {
  as(who);
  const recipe = await actions.saveRecipe({ title: `${who} soup`, servings: 2, ingredientLines: [`200 g ${who}bean`, `1 cup ${who}oat`], method: `${who} step`, mealPeriods: ["main"] });
  const other = await actions.saveRecipe({ title: `${who} pie`, servings: 2, ingredientLines: [`100 g ${who}flour`], mealPeriods: ["main"] });
  const list = await actions.createList(`${who} list`);
  const toMake = (await queries.ensureDefaultList()).id;
  await actions.setRecipeLists(recipe, [list, toMake]);
  const groceryList = await actions.createGroceryList(`${who} shop`);
  await actions.addGroceryItem(groceryList, `2 kg ${who}bean`);
  await actions.logCook(recipe);
  const done = await plan.importWeekAction(weekFor(who));
  assert.ok(done.ok, JSON.stringify(done));
  const deck = await rows(`select id from plan_meals where week_id = ${done.weekId} order by id`);
  // One of them is a variant, so splitting someone else's has something to split.
  const variant = { changes: [{ kind: "add", line: `1 ${who}plum` }], dish: { title: `${who} toast with plum`, servings: 1, ingredients: [{ item: `1 ${who}plum`, swaps: [] }], steps: [], macros: { calories: 1, protein_g: 1, fat_g: 1 } } };
  await db.execute(sql`update plan_meals set variant = ${JSON.stringify(variant)}::jsonb where id = ${deck[1].id}`);
  await plan.deckDone(deck[0].id);
  await plan.rateMeal(deck[0].id, 5, `${who} note`);
  await checkin.keepWeekNotes({ how: `${who} note about the week`, leftovers: "", notes: "" }, DAY);
  const [photo] = await rows(`insert into photos (recipe_id, storage_path, url, caption, is_cover) values (${recipe}, '${who}/1.jpg', 'https://x.test/${who}.jpg', '${who} photo', true) returning id`);
  const [item] = await rows(`select id from grocery_items where list_id = ${groceryList}`);
  const [ingredient] = (await queries.getRecipe(recipe)).ingredients;
  await actions.setIngredientNutrition(ingredient.id, recipe, { calories: 111, proteinG: 1, carbsG: 1, fatG: 1, fiberG: 1, sugarG: 1 });
  has[who] = { recipe, other, ingredient, list, toMake, groceryList, autoList: (await queries.ensureAutoList()).id, item: item.id, photo: photo.id, meals: deck.map((d) => d.id), week: done.weekId };
}

before(async () => {
  if (!enabled) return;
  ({ db } = await import("@/db"));
  ({ sql } = await import("drizzle-orm"));
  auth = await import("@/lib/auth/actions");
  actions = await import("@/lib/actions");
  grocery = await import("@/lib/grocery-actions");
  sheet = await import("@/lib/recipe-sheet-actions");
  plan = await import("@/lib/plan/actions");
  checkin = await import("@/lib/plan/checkin-actions");
  weekNotes = await import("@/lib/plan/notes-actions");
  cook = await import("@/lib/cook/actions");
  server = await import("@/lib/plan/server");
  notes = await import("@/lib/plan/notes");
  cookServer = await import("@/lib/cook/server");
  queries = await import("@/lib/queries");
  photos = await import("@/app/api/photos/route");
  await db.execute(sql.raw(`set client_min_messages = warning; truncate table ${[...TABLES, "people", "sessions", "ai_use"].join(", ")} restart identity cascade`));
  // Ana is the first person, Ben a friend she invites.
  await db.execute(sql.raw(`update people set email = 'ana@example.com', name = 'Ana' where id = 1`));
  for (const who of ["ana", "ben"] as const) {
    if (who === "ben") assert.deepEqual(await auth.invite(" Ben@Example.com "), {});
    jar.clear();
    assert.deepEqual(await auth.sendCode(`${who}@example.com`), {});
    assert.deepEqual(await auth.signIn(`${who}@example.com`, "123 456"), { named: who === "ana" });
    session[who] = jar.get(COOKIE)!;
  }
  await setUp("ana");
  await setUp("ben");
});

/** Runs it, whether or not it refuses out loud. */
const attempt = async (fn: () => unknown) => {
  try {
    return await fn();
  } catch (e) {
    // A refusal is fine. A broken test isn't: these come from a call that never reached the check.
    assert.ok(!(e instanceof TypeError || e instanceof ReferenceError), String((e as Error).stack));
    return null;
  }
};

/** One call per exported action. Those that take no id of someone's things only make or change the caller's own. */
const crop = { x: 10, y: 10, zoom: 2 };
const macros = { calories: 9, proteinG: 9, carbsG: 9, fatG: 9, fiberG: 9, sugarG: 9 };
const CALLS: Record<string, Record<string, (h: Theirs, mine: Theirs) => unknown>> = {
  actions: {
    saveRecipe: (h) => actions.saveRecipe({ id: h.recipe, title: "stolen", servings: 1, ingredientLines: ["1 egg"], mealPeriods: ["main"] }),
    updateRecipeField: (h) => actions.updateRecipeField(h.recipe, "title", "stolen"),
    setIngredientNutrition: async (h, mine) => {
      await attempt(() => actions.setIngredientNutrition(h.ingredient.id, h.recipe, macros));
      await actions.setIngredientNutrition(h.ingredient.id, mine.recipe, macros);
    },
    switchToIngredientNutrition: (h) => actions.switchToIngredientNutrition(h.recipe),
    setRecipeCalories: (h) => actions.setRecipeCalories(h.recipe, 5),
    removeRecipe: (h) => actions.removeRecipe(h.recipe),
    deleteRecipe: (h) => actions.deleteRecipe(h.recipe),
    setPhotoCrop: (h) => actions.setPhotoCrop(h.recipe, crop),
    setPlate: (h) => actions.setPlate(h.recipe, "gingham"),
    toggleFavorite: (h) => actions.toggleFavorite(h.recipe, true),
    createList: () => actions.createList("ana list"),
    renameList: (h) => actions.renameList(h.list, "stolen"),
    deleteList: (h) => actions.deleteList(h.list),
    setRecipeLists: async (h, mine) => {
      await attempt(() => actions.setRecipeLists(h.recipe, [mine.list]));
      await actions.setRecipeLists(mine.recipe, [h.list, h.toMake]);
    },
    clearList: (h) => actions.clearList(h.list),
    rebuildAutoList: () => actions.rebuildAutoList(),
    createGroceryList: () => actions.createGroceryList("ana shop"),
    renameGroceryList: (h) => actions.renameGroceryList(h.groceryList, "stolen"),
    deleteGroceryList: (h) => actions.deleteGroceryList(h.groceryList),
    addGroceryItem: (h) => actions.addGroceryItem(h.groceryList, "stolen"),
    toggleGroceryItem: (h) => actions.toggleGroceryItem(h.item, true),
    renameGroceryItem: (h) => actions.renameGroceryItem(h.item, "stolen"),
    deleteGroceryItem: (h) => actions.deleteGroceryItem(h.item),
    clearCheckedItems: (h) => actions.clearCheckedItems(h.groceryList),
    setCoverPhoto: async (h, mine) => {
      await attempt(() => actions.setCoverPhoto(h.photo, h.recipe));
      await actions.setCoverPhoto(h.photo, mine.recipe);
    },
    updatePhotoCaption: async (h, mine) => {
      await attempt(() => actions.updatePhotoCaption(h.photo, h.recipe, "stolen"));
      await actions.updatePhotoCaption(h.photo, mine.recipe, "stolen");
    },
    logCook: (h) => actions.logCook(h.recipe),
    undoLastCook: (h) => actions.undoLastCook(h.recipe),
    setMealPeriods: (h) => actions.setMealPeriods(h.recipe, ["snack"]),
    setServings: (h) => actions.setServings(h.recipe, 9),
    toggleOption: async (h, mine) => {
      await attempt(() => actions.toggleOption(h.ingredient.id, h.recipe));
      await actions.toggleOption(h.ingredient.id, mine.recipe);
    },
    chooseOption: async (h, mine) => {
      await attempt(() => actions.chooseOption(h.ingredient.id, h.recipe));
      await actions.chooseOption(h.ingredient.id, mine.recipe);
    },
    addOption: (h) => actions.addOption(h.recipe, "x", "1 egg"),
    updateIngredientLine: async (h, mine) => {
      await attempt(() => actions.updateIngredientLine(h.ingredient.id, h.recipe, "1 egg"));
      await actions.updateIngredientLine(h.ingredient.id, mine.recipe, "1 egg");
    },
    addIngredientLine: (h) => actions.addIngredientLine(h.recipe, "1 egg"),
    addSwap: async (h, mine) => {
      await attempt(() => actions.addSwap(h.ingredient.id, h.recipe, "1 egg"));
      await actions.addSwap(h.ingredient.id, mine.recipe, "1 egg");
    },
    removeIngredient: async (h, mine) => {
      await attempt(() => actions.removeIngredient(h.ingredient.id, h.recipe));
      await actions.removeIngredient(h.ingredient.id, mine.recipe);
    },
    restoreIngredient: (h, mine) => actions.restoreIngredient(h.recipe, mine.ingredient),
  },
  grocery: { restoreGroceryItem: (h) => grocery.restoreGroceryItem(h.groceryList, { name: "stolen", quantity: 1, unit: null, checked: false, position: 0, detail: null, isManual: true }) },
  sheet: { loadRecipeForSheet: (h) => sheet.loadRecipeForSheet(h.recipe) },
  plan: {
    importWeekAction: () => plan.importWeekAction(weekFor("ana")),
    findSavedRecipe: () => plan.findSavedRecipe("ana soup", null).then((r: unknown) => r && assert.notEqual((r as Any).id, has.ana.recipe)),
    findSimilarRecipe: () => plan.findSimilarRecipe(nearAna).then((r: unknown) => r && assert.notEqual((r as Any).saved.id, has.ana.recipe)),
    mergeIntoSaved: (h) => plan.mergeIntoSaved(h.recipe, { ...nearAna, title: "stolen" }),
    deckDone: (h) => plan.deckDone(h.meals[1]),
    deckSkip: (h) => plan.deckSkip(h.meals[1]),
    deckSwap: async (h) => {
      // One of his that can still be swapped, whatever the calls before this did to his week.
      const [queued] = await rows(`select m.id from plan_meals m where m.status = 'queued' and m.week_id = (select max(id) from plan_weeks where owner_id = 2)`);
      assert.ok(queued);
      const [alt] = await rows(`select id from plan_meals where week_id = ${h.week} and status = 'alternate'`);
      for (const key of [`alt:${alt.id}`, `week:${h.meals[1]}`, `rot:${h.recipe}`]) {
        await attempt(() => plan.deckSwap(h.meals[1], key));
        await attempt(() => plan.deckSwap(queued.id, key));
      }
    },
    deckUndo: (h) => plan.deckUndo(h.meals[0]),
    deckRestore: (h) => plan.deckRestore(h.meals[0], DAY),
    deckPutBack: (h) => plan.deckPutBack(h.meals[0], { date: DAY, position: 0 }),
    deckAgain: (h) => plan.deckAgain(h.meals[0], DAY),
    deckUnagain: (h) => plan.deckUnagain(h.meals[1]),
    deckWhy: (h) => plan.deckWhy(h.meals[0], "No time"),
    judgeMeal: (h) => plan.judgeMeal(h.meals[0], { verdict: "no", reasons: [], note: "stolen" }),
    judgeDishListed: () => plan.judgeDishListed("ana soup", { verdict: "no", reasons: [], note: "stolen" }),
    madeThis: (h) => plan.madeThis(h.recipe, DAY, "dinner"),
    unmadeThis: (h) => plan.unmadeThis(h.meals[0]),
    rateMeal: (h) => plan.rateMeal(h.meals[0], 1, "stolen"),
    saveToWheel: (h) => plan.saveToWheel(h.meals[0]),
    splitOut: (h) => plan.splitOut(h.meals[1]),
    undoSplit: (h) => plan.undoSplit(h.recipe),
  },
  checkin: {
    pastWeekNotes: () => checkin.pastWeekNotes(),
    keepWeekNotes: () => checkin.keepWeekNotes({ how: "stolen", leftovers: "", notes: "" }, DAY),
  },
  weekNotes: { weekNotesAction: () => weekNotes.weekNotesAction() },
  cook: { checkGroceries: (h) => cook.checkGroceries([h.item], true) },
};
const nearAna = { title: "ana soup pot", servings: 1, slots: [{ options: [{ line: "1 stolen egg", selected: true }] }], method: null, mealPeriods: ["main"], sourceUrl: null };
const READS: Record<string, Record<string, (h: Theirs) => unknown>> = {
  queries: {
    listRecipes: async (h) => [await queries.listRecipes(), await queries.listRecipes({ query: "ana" }), await queries.listRecipes({ listId: h.list })],
    getIngredientNames: () => null, // takes ids the caller already read through listRecipes
    getRecipe: (h) => queries.getRecipe(h.recipe),
    getLearnedFoods: () => queries.getLearnedFoods(),
    listLists: () => queries.listLists(),
    listAlbums: () => queries.listAlbums(),
    getList: (h) => queries.getList(h.list),
    ensureDefaultList: () => queries.ensureDefaultList(),
    getPlanIngredients: () => queries.getPlanIngredients(),
    getGroceryLists: () => queries.getGroceryLists(),
    ensureAutoList: () => queries.ensureAutoList(),
  },
  server: {
    getOnWheel: async (h) => assert.equal((await server.getOnWheel())(h.recipe), false),
    getLastNote: (h) => (void h, server.getLastNote("ana salad")),
    getMadeMeals: () => server.getMadeMeals(),
    hasMade: () => server.hasMade(),
    getVerdicts: () => server.getVerdicts(),
    listNoMore: () => server.listNoMore(),
    savedDishes: async () => [...(await server.savedDishes(2)).values()],
    savedCookbook: async () => [...(await server.savedCookbook(2)).values()],
    getVariants: async (h) => assert.deepEqual(await server.getVariants((await rows(`select recipe_id as id from plan_meals where id = ${h.meals[1]}`))[0].id), []),
    changesOf: () => null, // takes a meal the caller already read
    findTwin: () => server.findTwin("ana pie", null),
    findSimilarTo: () => server.findSimilarTo({ ...nearAna, title: "ana pie slice", slots: [] }),
    getCurrentWeek: () => server.getCurrentWeek(),
    nextMealId: async (h) => assert.ok(!h.meals.includes(await server.nextMealId(DAY))),
    getWeekListId: async (h) => assert.notEqual(await server.getWeekListId(), (await rows(`select grocery_list_id as id from plan_weeks where id = ${h.week}`))[0].id),
    getDeckData: () => server.getDeckData(),
    weekMealCount: async (h) => assert.equal(Number((await server.weekMealCount(h.week)) ?? 0), 0),
    getRotationRecipeIds: async () => {
      const mine = new Set((await rows(`select id from recipes where owner_id = 2`)).map((r) => r.id));
      for (const id of await server.getRotationRecipeIds()) assert.ok(mine.has(id));
    },
    getCookedMeal: (h) => server.getCookedMeal(h.meals[0]),
    getGroceriesHref: () => server.getGroceriesHref(),
  },
  notes: { buildWeekNotes: () => notes.buildWeekNotes() },
  // Read before Ben imports a week with Ana's dish names: its list of saved recipes would then rightly show his own copies.
  checkin: { lastWeekAction: () => checkin.lastWeekAction() },
  cookServer: { getCookData: (h) => cookServer.getCookData(h.meals[1]) },
};
// These are reached only through the actions above, which are all called.
const THROUGH_ACTIONS = ["importWeek", "mergeNew", "judgeDish", "judgeListed", "logMade", "unlogMade", "saySkipped", "markDone", "markSkipped", "swapMeal", "restoreMeal", "putBackMeal", "addMealAgain", "removeMealCopy", "undoMeal", "rateMealRow", "saveMealToWheel", "splitVariant", "unsplitVariant"];

t("every action and read is in this file, so a new one can't be forgotten", () => {
  const modules: Any = { actions, grocery, sheet, plan, checkin, weekNotes, cook, queries, server, notes, cookServer };
  for (const [name, mod] of Object.entries<Any>(modules)) {
    const covered = new Set([...Object.keys(CALLS[name] ?? {}), ...Object.keys(READS[name] ?? {}), ...(name === "server" ? THROUGH_ACTIONS : []), "stepsOf", "isOnWheel"]);
    const missing = Object.keys(mod).filter((k) => typeof mod[k] === "function" && k !== "default" && !covered.has(k));
    assert.deepEqual(missing, [], `${name}: say here what someone else can do with it`);
  }
});

t("reading: Ben is shown nothing of Ana's", async () => {
  as("ben");
  for (const [mod, calls] of Object.entries(READS))
    for (const [name, call] of Object.entries(calls)) {
      const seen = JSON.stringify((await call(has.ana)) ?? null);
      assert.ok(!/\bana/.test(seen), `${mod}.${name} showed ${seen.slice(0, 300)}`);
    }
});

t("Ben does see his own", async () => {
  as("ben");
  assert.equal((await queries.getRecipe(has.ben.recipe)).title, "ben soup");
  assert.equal((await server.getMadeMeals())[0].title, "ben salad");
  assert.match(JSON.stringify(await server.getDeckData()), /ben stew/);
  assert.equal(await server.getOnWheel().then((on: Any) => typeof on(has.ben.recipe)), "boolean");
  assert.equal(Object.keys(await queries.getLearnedFoods()).some((k) => k.includes("ben")), true);
});

t("saving: nothing Ben does with Ana's ids changes a row of hers", async () => {
  const hers = `(select id from recipes where owner_id = 1)`;
  const anas = async () => {
    const all: Record<string, unknown> = {};
    for (const q of [
      "recipes x where owner_id = 1", "lists x where owner_id = 1", "grocery_lists x where owner_id = 1", "plan_weeks x where owner_id = 1", "learned_ingredients x where owner_id = 1", "week_notes x where owner_id = 1",
      `ingredients x where recipe_id in ${hers}`, `photos x where recipe_id in ${hers}`, `cooks x where recipe_id in ${hers}`,
      `list_recipes x where recipe_id in ${hers} or list_id in (select id from lists where owner_id = 1)`,
      "grocery_items x where list_id in (select id from grocery_lists where owner_id = 1)", "plan_meals x where week_id in (select id from plan_weeks where owner_id = 1)",
    ])
      all[q] = (await rows(`select to_jsonb(x) as row from ${q}`)).map((r) => JSON.stringify(r.row)).sort();
    return all;
  };
  const was = await anas();
  assert.ok(Object.values(was).every((r) => (r as unknown[]).length), "Ana has something in every table");
  for (const [mod, calls] of Object.entries(CALLS))
    for (const [name, call] of Object.entries(calls)) {
      as("ben");
      const seen = JSON.stringify((await attempt(() => call(has.ana, has.ben))) ?? null);
      assert.ok(!/\bana (soup|pie|salad|toast|stew|note|step|photo)/.test(seen), `${mod}.${name} showed ${seen.slice(0, 300)}`);
      assert.deepEqual(await anas(), was, `${mod}.${name} changed something of Ana's`);
    }
  // Nor did he end up with something of his hanging off hers.
  const crossed = await rows(`select 1 from plan_meals m join plan_weeks w on w.id = m.week_id join recipes r on r.id = m.recipe_id where r.owner_id <> w.owner_id
    union all select 1 from list_recipes lr join lists l on l.id = lr.list_id join recipes r on r.id = lr.recipe_id where l.owner_id <> r.owner_id`);
  assert.equal(crossed.length, 0);
});

t("photos: Ben can't add to, change or delete Ana's", async () => {
  as("ben");
  const was = await everything();
  const form = new FormData();
  form.set("recipeId", String(has.ana.recipe));
  assert.equal((await photos.POST(new Request("http://x.test", { method: "POST", body: form }))).status, 404);
  const del = await photos.DELETE(new Request(`http://x.test?id=${has.ana.photo}`, { method: "DELETE", body: JSON.stringify({ id: has.ana.photo }) }));
  assert.ok(del.status < 500);
  assert.equal((await photos.PATCH(new Request("http://x.test", { method: "PATCH", body: JSON.stringify({ id: has.ana.photo, caption: "stolen", makeCover: true }) }))).status, 404);
  assert.deepEqual(await everything(), was);
});

t("signed out: no action or read does anything, and routes answer 401", async () => {
  as(null);
  const was = await everything();
  for (const [mod, calls] of [...Object.entries(CALLS), ...Object.entries(READS)])
    for (const [name, call] of Object.entries(calls)) {
      if (name === "getIngredientNames" || ["savedDishes", "savedCookbook"].includes(name) || name === "changesOf") continue; // handed the owner's own ids or meal
      if (["setIngredientNutrition", "setRecipeLists", "setCoverPhoto", "updatePhotoCaption", "toggleOption", "chooseOption", "updateIngredientLine", "addSwap", "removeIngredient", "deckSwap"].includes(name)) {
        await attempt(() => call(has.ana, has.ben));
        continue;
      }
      await assert.rejects(async () => call(has.ana, has.ben), /NEXT_REDIRECT/, `${mod}.${name} answered someone signed out`);
    }
  for (const [path, method] of [["photos", "POST"], ["photos", "DELETE"], ["photos", "PATCH"], ["scan", "POST"], ["import", "POST"]] as const) {
    const route: Any = await import(`@/app/api/${path}/route`);
    assert.equal((await route[method](new Request("http://x.test", { method, body: "{}" }))).status, 401, path);
  }
  assert.deepEqual(await everything(), was);
});

t("signing in: only invited people, with the right code, a few tries, and one code a minute", async () => {
  jar.clear();
  const asked = async () => (await rows("select email, code_sent_at, code_tries from people order by id")).map((r) => JSON.stringify(r));
  const was = await asked();
  assert.deepEqual(await auth.sendCode("stranger@example.com"), {}, "a stranger is told the same as a friend");
  assert.deepEqual(await asked(), was);
  assert.ok((await auth.signIn("stranger@example.com", "123456")).error);
  assert.ok((await auth.signIn("ben@example.com", "123456")).error, "no code was asked for");

  await auth.sendCode("ben@example.com");
  const sent = await asked();
  await auth.sendCode("ben@example.com");
  assert.deepEqual(await asked(), sent, "a second code within the minute isn't sent");
  // All at once, which must not get round the count.
  const wrong = await Promise.all(Array.from({ length: 15 }, () => auth.signIn("ben@example.com", "000000")));
  assert.ok(wrong.every((r) => r.error));
  assert.ok((await auth.signIn("ben@example.com", "123456")).error, "locked after ten wrong tries, even with the right code");
  await db.execute(sql.raw("update people set code_sent_at = code_sent_at - interval '2 minutes'"));
  await auth.sendCode("ben@example.com");
  assert.ok((await auth.signIn("ben@example.com", "123456")).error, "a new code doesn't reset the count");
  await db.execute(sql.raw("update people set code_sent_at = code_sent_at - interval '2 hours'"));
  await auth.sendCode("ben@example.com");
  assert.equal((await auth.signIn("ben@example.com", "123456")).error, undefined);
  const [kept] = await rows("select token_hash from sessions order by created_at desc limit 1");
  assert.notEqual(kept.token_hash, jar.get(COOKIE), "only a hash is kept");
  assert.equal((await queries.getRecipe(has.ben.other))?.title, "ben pie");

  const token = jar.get(COOKIE)!;
  await auth.signOut();
  assert.equal(jar.has(COOKIE), false);
  jar.set(COOKIE, token);
  await assert.rejects(() => queries.listRecipes(), /NEXT_REDIRECT/, "a signed-out cookie is dead");
});

t("a name is the caller's own, and without accounts it's the first person's and nothing else opens up", async () => {
  const { myName } = await import("@/lib/auth/me");
  as("ben");
  assert.deepEqual(await auth.saveName("  Ben   Two "), {});
  assert.equal(await myName(), "Ben Two");
  as("ana");
  assert.equal(await myName(), "Ana");
  as(null);
  assert.ok((await auth.saveName("Nobody")).error);
  await assert.rejects(() => myName(), /NEXT_REDIRECT/);

  const before = await rows("select id, email from people order by id");
  process.env.ACCOUNTS = "";
  try {
    assert.equal(await myName(), "Ana");
    assert.ok((await auth.saveName("   ")).error);
    assert.deepEqual(await auth.saveName("Ana Lopez"), {});
    assert.ok((await auth.invite("dan@example.com")).error);
    assert.ok((await auth.deleteAccount()).error);
    await auth.takeBackInvite(2);
  } finally {
    process.env.ACCOUNTS = "on";
  }
  assert.deepEqual(await rows("select id, email from people order by id"), before);
  assert.deepEqual((await rows("select name from people order by id")).map((r) => r.name), ["Ana Lopez", "Ben Two"]);
});

t("inviting: only someone allowed to, and only their own unanswered invites come back", async () => {
  as("ben");
  assert.ok((await auth.invite("cat@example.com")).error);
  as("ana");
  assert.deepEqual(await auth.invite("cat@example.com"), {});
  assert.ok((await auth.invite("CAT@example.com")).error, "invited twice");
  assert.ok((await auth.invite("not an email")).error);
  const [cat] = await rows("select id from people where email = 'cat@example.com'");
  as("ben");
  await auth.takeBackInvite(cat.id);
  as("ana");
  await auth.takeBackInvite(2);
  assert.equal((await rows("select id from people")).length, 3, "Ben has joined, so he stays");
  await auth.takeBackInvite(cat.id);
  assert.equal((await rows("select id from people")).length, 2);
});

t("Claude: a friend's month runs out, the first person's doesn't", async () => {
  const { spendClaude } = await import("@/lib/auth/ai-use");
  const { MONTHLY } = await import("@/lib/auth/rules");
  as("ben");
  const used = await Promise.all(Array.from({ length: MONTHLY.read + 5 }, () => spendClaude("read")));
  assert.equal(used.filter(Boolean).length, MONTHLY.read);
  assert.equal(await spendClaude("ask"), true, "voice questions are counted on their own");
  assert.equal(await spendClaude("read", new Date("2027-02-02")), true, "and it starts again next month");
  as("ana");
  for (let i = 0; i < MONTHLY.read + 5; i++) assert.equal(await spendClaude("read"), true);
  as(null);
  assert.equal(await spendClaude("read"), false);
});

t("deleting an account takes everything of theirs and nothing of anyone else's", async () => {
  as("ana");
  assert.ok((await auth.deleteAccount()).error, "the first person can't");
  as("ben");
  assert.deepEqual(await auth.deleteAccount(), {});
  assert.deepEqual((await rows("select id from people")).map((r) => r.id), [1]);
  for (const name of ["recipes", "lists", "grocery_lists", "plan_weeks", "learned_ingredients", "week_notes"]) {
    const owners = (await rows(`select distinct owner_id from ${name}`)).map((r) => r.owner_id);
    assert.deepEqual(owners, [1], name);
  }
  assert.doesNotMatch(JSON.stringify(await everything()), /\bben/);
  as("ana");
  assert.equal((await queries.getRecipe(has.ana.recipe)).title, "ana soup");
  await Promise.all(later);
});
