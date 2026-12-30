/**
 * Ellie, Dec 30: "if it's just like turkey sandwich with oranges, like I think it should just use my old turkey sandwich
 * recipe and then like add oranges. Or if it's like just like swapping out one ingredient, you should just add that as a swap."
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery, weekTab } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const SHOTS = process.env.VARIANT_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).then(() => page.waitForTimeout(700)).then(() => page.screenshot({ path: `${SHOTS}/${name}.png` }));
};
const count = (table: string) => Number(sql(`select count(*) from ${table}`));
const latest = (key: string, what: string) => sql(`select ${what} from plan_meals where plan_key = '${key}' order by id desc limit 1`);

const macros = (calories: number) => ({ calories, protein_g: 30, carbs_g: 40, fat_g: 12, fiber_g: 6 });
const SANDWICH = ["2 slices whole wheat bread", "90 g deli turkey breast", "20 g cheddar cheese", "10 g mustard"];
const REST = ["1 turkey breakfast sausage link (25 g)", "1 large egg", "15 g baby spinach", "2 clementines"];
const turkey = { title: "Turkey sandwich", servings: 1, minutes: 5, ingredients: SANDWICH, steps: ["Toast the bread.", "Stack the turkey, cheddar and mustard."], macros: macros(330) };
const oranges = { ...turkey, title: "Turkey sandwich with oranges", variant_of: "Turkey sandwich", ingredients: [...SANDWICH, "2 medium oranges"], steps: [...turkey.steps, "Peel the oranges and eat them on the side."], macros: macros(450) };
const muffin = { title: "Breakfast sandwich with turkey sausage", servings: 1, minutes: 12, ingredients: ["1 whole wheat English muffin", ...REST], steps: ["Brown the sausage 6 to 8 min, medium.", "Toast the English muffin.", "Scramble the egg and spinach in the same pan.", "Stack it all on the muffin."], macros: macros(366) };
const bun = { ...muffin, title: "Breakfast sandwich on a burger bun", ingredients: ["1 whole wheat burger bun", ...REST], macros: macros(372) };

let weeks = 0;
async function paste(page: Page, meals: unknown[]) {
  const reply = "```json\n" + JSON.stringify({ format: "recipe-box/week@1", week_of: "2026-12-14", meals, groceries: [], notes: `Week ${++weeks}` }) + "\n```";
  const before = count("plan_weeks");
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  const box = page.getByRole("textbox", { name: "Claude's reply" });
  await expect(async () => {
    if (!(await box.isVisible())) await page.getByRole("button", { name: "Copy for Claude" }).click({ timeout: 2000 });
    await expect(box).toBeVisible({ timeout: 500 });
  }).toPass();
  await box.fill(reply);
  await page.getByRole("button", { name: "Add to plan" }).click();
  await expect.poll(() => count("plan_weeks")).toBe(before + 1);
  await expect(page.getByRole("heading", { level: 1, name: "Plan" })).toBeVisible();
}
const on = (id: string, date: string, period: string, dish: object, more = {}) => ({ id, date, period, ...dish, ...more });
/** Her two sandwiches, both made, then a week with a variant of each. */
async function twoVariants(page: Page) {
  await paste(page, [on("mon-breakfast", "2026-12-14", "breakfast", muffin), on("mon-lunch", "2026-12-14", "lunch", turkey)]);
  sql("update plan_meals set status = 'done' where week_id = 2");
  sql("insert into cooks (recipe_id) select recipe_id from plan_meals where week_id = 2");
  const before = count("recipes");
  await paste(page, [
    on("wed-breakfast", "2026-12-16", "breakfast", bun),
    on("wed-lunch", "2026-12-16", "lunch", oranges),
    on("thu-lunch", "2026-12-17", "lunch", { ...oranges, title: "Leftover turkey sandwich" }, { leftover_of: "wed-lunch" }),
  ]);
  expect(count("recipes"), "neither made a new recipe").toBe(before);
}
const card = (page: Page, name: RegExp) => page.getByRole("article", { name });
async function openCard(page: Page, name: RegExp) {
  const c = card(page, name).first();
  await expect(async () => {
    if ((await c.locator("[data-meal-toggle]").getAttribute("aria-expanded")) !== "true") await c.locator("[data-meal-toggle]").click();
    await expect(c.locator("[data-meal-toggle]")).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  return c;
}

test("V-1 an addition is her recipe with that day's extra, in the list, the steps, the numbers and cooking", async ({ page }) => {
  await twoVariants(page);
  expect(latest("wed-lunch", "title")).toBe("Turkey sandwich");
  expect(latest("wed-lunch", "recipe_id")).toBe(latest("mon-lunch", "recipe_id"));
  const kcal = Number(latest("wed-lunch", "calories"));
  expect(kcal, "hers plus two oranges").toBeGreaterThan(400);
  expect(sql("select count(*) from ingredients where raw like '%orange%'"), "her recipe is as it was").toBe("0");

  const c = await openCard(page, /Lunch: Turkey sandwich/);
  await expect(c.locator("[data-meal-variant]")).toHaveText("+ oranges");
  await expect(c.getByRole("listitem").filter({ hasText: "oranges" })).toBeVisible();
  await shot(page, "plan-add");
  await c.getByRole("tab", { name: "Steps" }).click();
  await expect(c.getByText("With oranges: Peel the oranges and eat them on the side.")).toBeVisible();
  await expect(card(page, /Leftover turkey sandwich, \+ oranges/)).toBeVisible();

  await page.goto(`/cook/${latest("wed-lunch", "id")}?page=ingredients&${DS}`);
  await expect(page.getByText(/oranges/i).first()).toBeVisible();
});

test("V-2 a swap is that day's ingredient, and joins the recipe's own swaps without being chosen", async ({ page }) => {
  await twoVariants(page);
  const c = await openCard(page, /Breakfast: Breakfast sandwich/);
  await expect(c.locator("[data-meal-variant]")).toHaveText("Burger bun instead of English muffin");
  await expect(c.getByRole("listitem").first(), "where the muffin was").toContainText("burger bun");
  await expect(c.getByRole("listitem").filter({ hasText: "English muffin" })).toHaveCount(0);
  await shot(page, "plan-swap");
  const recipe = latest("wed-breakfast", "recipe_id");
  expect(sql(`select string_agg(raw || ' ' || selected, ', ' order by position) from ingredients where recipe_id = ${recipe} and slot = (select slot from ingredients where recipe_id = ${recipe} and raw like '%muffin')`))
    .toBe("1 whole wheat English muffin true, 1 whole wheat burger bun false");
});

test("V-3 the recipe lists its variants, and one can be split out and put back", async ({ page }) => {
  await twoVariants(page);
  const recipe = latest("wed-lunch", "recipe_id");
  const before = count("recipes");
  const kcal = latest("wed-lunch", "calories");
  sql("insert into lists (name) values ('Rotation')");
  sql(`insert into list_recipes (list_id, recipe_id) select id, ${recipe} from lists where name = 'Rotation'`);
  await page.goto(`/?${DS}`);
  const history = await weekTab(page, "History");
  await history.getByRole("button", { name: /^Turkey sandwich/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "Turkey sandwich" });
  const variants = sheet.getByRole("region", { name: "Sides" });
  await expect(variants.getByRole("listitem")).toHaveCount(1);
  await expect(variants).toContainText("oranges");
  const servings = sheet.getByRole("group", { name: "Servings" });
  // Both read at once: the sheet may still be sliding up.
  expect(await variants.evaluate((v, s) => v.getBoundingClientRect().y < s!.getBoundingClientRect().y, await servings.elementHandle()), "above the servings").toBe(true);
  await expect(sheet.getByRole("region", { name: "Swaps" })).toHaveCount(0);
  await servings.scrollIntoViewIfNeeded();
  await shot(page, "recipe-variants");

  await expect(sheet.getByText("+ oranges"), "the only plus is Add ingredient's").toHaveCount(0);
  await variants.getByRole("button", { name: /oranges/ }).first().click();
  await servings.scrollIntoViewIfNeeded();
  await shot(page, "recipe-side-open");
  await variants.getByRole("button", { name: "Make it its own recipe: + oranges" }).click();
  await expect(sheet.getByText("Now its own recipe")).toBeVisible();
  await expect(variants).toHaveCount(0);
  await shot(page, "recipe-split");
  expect(count("recipes")).toBe(before + 1);
  expect(latest("wed-lunch", "title || ' ' || calories")).toBe("Turkey sandwich with oranges 450");
  expect(latest("thu-lunch", "title"), "a leftover keeps its name, and moves too").toBe("Leftover turkey sandwich");
  expect(latest("thu-lunch", "recipe_id")).toBe(latest("wed-lunch", "recipe_id"));
  expect(sql(`select count(*) from list_recipes where recipe_id = ${latest("wed-lunch", "recipe_id")}`), "on the wheel, like the one it came from").toBe("1");

  await sheet.getByRole("button", { name: "Undo" }).click();
  await expect(variants).toContainText("oranges");
  expect(count("recipes")).toBe(before);
  expect(latest("wed-lunch", "title || ' ' || recipe_id")).toBe(`Turkey sandwich ${recipe}`);
  expect(latest("wed-lunch", "calories")).toBe(kcal);
});

test("V-4 split from the Plan card: the swap it put on the recipe goes, a time it was made moves, and Undo brings both back", async ({ page }) => {
  await twoVariants(page);
  const recipe = latest("wed-breakfast", "recipe_id");
  const swaps = () => sql(`select count(*) from ingredients where recipe_id = ${recipe} and raw like '%burger bun'`);
  const cooks = (id: string) => sql(`select count(*) from cooks where recipe_id = ${id}`);
  // The same variant made earlier in the week.
  sql(`insert into plan_meals (week_id, recipe_id, plan_key, date, period, title, status, acted_at, variant) select week_id, recipe_id, 'tue-breakfast', '2026-12-15', period, title, 'done', now() - interval '1 day', variant from plan_meals where id = ${latest("wed-breakfast", "id")}`);
  sql(`insert into cooks (recipe_id, cooked_at) values (${recipe}, now() - interval '1 day')`);
  expect([swaps(), cooks(recipe)]).toEqual(["1", "2"]);
  await page.goto(`/?${DS}`);
  const c = await openCard(page, /Breakfast: Breakfast sandwich/);
  await c.getByRole("button", { name: "Make it its own recipe" }).click();
  await expect(card(page, /Breakfast: Breakfast sandwich on a burger bun$/)).toBeVisible();
  const own = latest("wed-breakfast", "recipe_id");
  expect([swaps(), cooks(recipe), cooks(own)]).toEqual(["0", "1", "1"]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page, /Breakfast sandwich with turkey sausage, Burger bun instead of English muffin/)).toBeVisible();
  await expect.poll(() => [swaps(), cooks(recipe)]).toEqual(["1", "2"]);
});

test("V-5 a variant Claude offers instead can be swapped in, and a split one is found by its own name next time", async ({ page }) => {
  await paste(page, [on("wed-lunch", "2026-12-16", "lunch", turkey, { alternates: [oranges] })]);
  const c = await openCard(page, /Lunch: Turkey sandwich/);
  await c.locator('[data-card-action="swap"]').focus();
  await page.keyboard.press("Enter");
  const option = page.getByRole("dialog", { name: "Swap lunch" }).locator("[data-swap-option]").filter({ hasText: "+ oranges" });
  await expect(option).toHaveCount(1);
  await shot(page, "swap-sheet");
  await option.getByRole("button").click();
  await expect(card(page, /Lunch: Turkey sandwich, \+ oranges/)).toBeVisible();
  // The card closes once, when the saved swap arrives with an id of its own.
  await expect.poll(() => sql("select status from plan_meals where plan_key = 'wed-lunch~alt1' order by id desc limit 1")).toBe("queued");
  await expect(async () => {
    await (await openCard(page, /Lunch: Turkey sandwich, \+ oranges/)).getByRole("button", { name: "Make it its own recipe" }).click({ timeout: 2000 });
  }).toPass();
  await expect(card(page, /Lunch: Turkey sandwich with oranges$/)).toBeVisible();
  const own = sql("select id from recipes where title = 'Turkey sandwich with oranges'");
  await paste(page, [on("wed-lunch", "2026-12-16", "lunch", oranges)]);
  expect(latest("wed-lunch", "recipe_id || coalesce(variant::text, ' plain')")).toBe(`${own} plain`);
});

test("V-6 a swap is listed under the ingredient it stands in for, and splits out from there", async ({ page }) => {
  await twoVariants(page);
  const before = count("recipes");
  await page.goto(`/?${DS}`);
  const history = await weekTab(page, "History");
  await history.getByRole("button", { name: /^Breakfast sandwich/ }).first().click();
  const sheet = page.getByRole("dialog", { name: /^Breakfast sandwich/ });
  const muffin = sheet.getByRole("listitem").filter({ hasText: "English muffin" }).first();
  await expect(muffin.locator("[data-swap-note]")).toHaveText("or burger bun");
  await expect(sheet.locator("[data-swap-note]")).toHaveCount(1);
  await expect(sheet.getByRole("region", { name: /Sides|Swaps/ })).toHaveCount(0);
  await shot(page, "recipe-swaps");
  await muffin.getByRole("button", { name: /English muffin/ }).first().click();
  await shot(page, "recipe-swap-open");
  await muffin.getByRole("button", { name: /^Make it its own recipe/ }).click();
  await expect(sheet.getByText("Now its own recipe")).toBeVisible();
  await expect(sheet.locator("[data-swap-note]")).toHaveCount(0);
  expect(count("recipes")).toBe(before + 1);
});
