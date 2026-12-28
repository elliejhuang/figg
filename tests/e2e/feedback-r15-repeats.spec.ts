/**
 * Feedback round 15 (Ellie, Dec 26, a voice call): "how can we double check that recipes aren't getting repeated? If Claude
 * sends multiple recipes ... I want the old recipe card to show up and not a new one", and a meal she likes that Claude
 * plans again should "reuse my old meal plan card".
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery, weekTab } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const SHOTS = process.env.R15_SHOTS;
const recipeOf = (key: string, week = 1) => sql(`select recipe_id from plan_meals where plan_key = '${key}' and week_id = ${week}`);
const count = (table: string) => Number(sql(`select count(*) from ${table}`));

const macros = { calories: 999, protein_g: 1, carbs_g: 1, fat_g: 1, fiber_g: 1 };
const dish = (title: string) => ({ title, servings: 1, minutes: 9, ingredients: ["999 g something else"], steps: ["Something else."], macros });
const meal = (id: string, period: string, title: string, more = {}) => ({ id, date: "2026-12-21", period, ...dish(title), ...more });
async function paste(page: Page, meals: unknown[]) {
  const reply = "```json\n" + JSON.stringify({ format: "recipe-box/week@1", week_of: "2026-12-21", meals, groceries: [] }) + "\n```";
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  const box = page.getByRole("textbox", { name: "Claude's reply" });
  await expect(async () => {
    if (!(await box.isVisible())) await page.getByRole("button", { name: /paste/i }).first().click();
    await expect(box).toBeVisible({ timeout: 500 });
  }).toPass();
  await box.fill(reply);
  await page.getByRole("button", { name: "Add to plan" }).click();
  await expect.poll(() => count("plan_weeks")).toBe(2);
}

test("R15-1 a week holds one recipe per dish, however often Claude lists it", () => {
  expect(sql("select count(*) - count(distinct title) from recipes")).toBe("0");
  expect(recipeOf("wed-dinner")).toBe(recipeOf("sun-dinner"));
});

test("R15-2 a dish planned again is her old card: not on the wheel, no rotation flag, title a little different", async ({ page }) => {
  const [tacos, salad] = [recipeOf("wed-dinner"), recipeOf("mon-lunch")];
  sql(`update ingredients set raw = '321 g black beans' where id = (select min(id) from ingredients where recipe_id = ${tacos})`);
  sql(`update recipes set calories = 777 where id = ${tacos}`);
  const before = count("recipes");
  await paste(page, [
    meal("mon-lunch", "lunch", "Sesame tofu bowl", { alternates: [dish("Chicken, Farro & Cucumber Salad"), dish("Turkey burger")] }),
    meal("mon-dinner", "dinner", "Black Bean & Sweet-Potato Taco"),
    meal("tue-lunch", "lunch", "Leftover tacos", { leftover_of: "mon-dinner" }),
  ]);
  expect(count("recipes"), "only the tofu bowl and the burger are new").toBe(before + 2);
  expect(recipeOf("mon-dinner", 2)).toBe(tacos);
  expect(recipeOf("tue-lunch", 2)).toBe(tacos);
  expect(recipeOf("mon-lunch~alt1", 2)).toBe(salad);
  expect(sql("select title || ' ' || calories from plan_meals where week_id = 2 and plan_key = 'mon-dinner'"), "her name and numbers").toBe("Black bean and sweet potato tacos 777");
  expect(sql("select title from plan_meals where week_id = 2 and plan_key = 'tue-lunch'")).toBe("Leftover tacos");
  expect(sql("select calories from plan_meals where week_id = 2 and plan_key = 'mon-lunch'"), "a new dish has Claude's").toBe("999");
  await expect(page.getByRole("heading", { level: 1, name: "Plan" })).toBeVisible();
  await expect(page.getByText("321 g").first()).toBeAttached();
});

test("R15-3 where old plans left copies, the one on the wheel wins, then the one she made", async ({ page }) => {
  const copy = (title: string) => sql(`with r as (insert into recipes (title, tags, meal_periods) select '${title}', '{meal plan}', '{main}' returning id) select id from r`).split("\n")[0];
  const [, made] = [copy("Black bean and sweet potato tacos"), copy("Chicken and broccoli")];
  copy("Chicken and broccoli");
  sql(`insert into cooks (recipe_id) values (${made})`);
  sql("insert into lists (name) values ('Rotation')");
  sql(`insert into list_recipes (list_id, recipe_id) select id, ${recipeOf("mon-dinner")} from lists where name = 'Rotation'`);
  await paste(page, [meal("mon-dinner", "dinner", "Black bean and sweet potato tacos"), meal("mon-lunch", "lunch", "Chicken and broccoli")]);
  expect(recipeOf("mon-dinner", 2)).toBe(recipeOf("mon-dinner"));
  expect(recipeOf("mon-lunch", 2)).toBe(made);
});

test("R15-4 made again still counts: one recipe, two rows in History", async ({ page }) => {
  sql("update plan_meals set status = 'done', rating = 5 where plan_key = 'mon-dinner'");
  await paste(page, [meal("mon-dinner", "dinner", "Black bean and sweet potato tacos")]);
  sql("update plan_meals set status = 'done' where week_id = 2");
  await page.goto(`/?${DS}`);
  const p = await weekTab(page, "History");
  await expect(p.getByRole("listitem").filter({ hasText: "Black bean and sweet potato tacos" })).toHaveCount(2);
});

async function typeRecipe(page: Page, title: string) {
  await page.goto(`/recipes/new?${DS}`);
  await expect(async () => {
    await page.getByRole("textbox", { name: "Recipe name" }).fill(title);
    await page.getByRole("button", { name: "Snack" }).click();
    await expect(page.getByRole("button", { name: "Snack" })).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: "Save" }).last().click();
}

test("R15-5 adding a recipe she has shows the saved one; adding it anyway still works", async ({ page }) => {
  const before = count("recipes");
  const saved = sql("select id from recipes where title = 'Banana oat pancakes'");
  await typeRecipe(page, "Banana-Oat Pancake");
  const d = page.getByRole("dialog", { name: "You already have this one" });
  await expect(d.getByText("Banana oat pancakes")).toBeVisible();
  if (SHOTS) {
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/already-saved.png` });
  }
  expect(count("recipes")).toBe(before);
  await d.getByRole("button", { name: "Open saved recipe" }).click();
  await expect(page).toHaveURL(new RegExp(`/recipes/${saved}$`));
  await typeRecipe(page, "Banana oat pancakes");
  await d.getByRole("button", { name: "Add as a new recipe" }).click();
  await expect.poll(() => count("recipes")).toBe(before + 1);
});

test("R15-6 a pasted recipe she has is caught as soon as it's read; a plan-only dish isn't in the way", async ({ page }) => {
  const recipe = (title: string, sourceUrl: string | null) => ({ title, description: null, imageUrl: null, sourceUrl, sourceName: null, servings: 2, prepMinutes: null, cookMinutes: null, tags: [], ingredientLines: ["2 large eggs"], stepLines: ["Cook."], nutrition: null });
  let answer = recipe("Spicy Peanut Noodle", null);
  await page.route("**/api/import", (r) => r.fulfill({ json: { recipe: answer } }));
  const read = async () => {
    await page.goto(`/recipes/import?mode=text&${DS}`);
    await expect(async () => {
      await page.getByRole("textbox").fill("anything at all");
      await page.getByRole("button", { name: "Read it" }).click({ timeout: 1000 });
    }).toPass();
    await expect(page.getByRole("textbox", { name: "Recipe name" })).toHaveValue(answer.title);
  };
  const d = page.getByRole("dialog", { name: "You already have this one" });
  await read();
  await expect(d.getByText("Spicy peanut noodles")).toBeVisible();
  await d.getByRole("button", { name: "Add as a new recipe" }).click();
  await expect(d).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Recipe name" })).toBeVisible();
  sql("update recipes set source_url = 'https://example.com/chicken' where title = 'Lemon herb roast chicken'");
  answer = recipe("The best chicken ever", "https://example.com/chicken");
  await read();
  await expect(d.getByText("Lemon herb roast chicken")).toBeVisible();
  answer = recipe("Turkey taco skillet", null);
  await read();
  await page.waitForTimeout(800);
  await expect(d).toHaveCount(0);
});

/**
 * Ellie, Dec 26: "just double it for the time I'm making it", then "that should only be available in voice mode when you're
 * actually cooking". Tacos are planned on Monday, Wednesday, Saturday and Sunday.
 */
test("R15-7 amounts change only while cooking, and only for that meal; the recipe and its other days don't", async ({ page }) => {
  const id = (key: string) => sql(`select id from plan_meals where plan_key = '${key}'`);
  const saved = () => sql(`select r.servings || ' ' || r.calories || ' ' || (select string_agg(raw, ';' order by position) from ingredients where recipe_id = r.id) || (select string_agg(calories::text, ',' order by id) from plan_meals) from recipes r where r.id = ${recipeOf("wed-dinner")}`);
  const before = saved();
  const sizes = page.getByRole("group", { name: "Change all amounts" });
  const list = page.getByRole("region", { name: "Ingredients" });
  await pinClock(page);

  await page.goto(`/cook/${id("wed-dinner")}?page=ingredients&${DS}`);
  await expect(sizes.getByRole("button", { name: "The recipe as written" })).toHaveAttribute("aria-pressed", "true");
  await expect(list).toContainText("300 g Chicken breast");
  const double = sizes.getByRole("button", { name: "Double the recipe" });
  await expect(async () => {
    await double.click();
    await expect(double).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
  await expect(list).toContainText("600 g Chicken breast");
  await expect(double).toBeInViewport({ ratio: 1 });
  expect(await sizes.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  if (SHOTS) {
    await page.addStyleTag({ content: "nextjs-portal { display: none }" });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/cooking-doubled.png` });
  }

  await page.reload();
  await expect(list, "still doubled if she steps out and back").toContainText("600 g Chicken breast");
  await sizes.getByRole("button", { name: "Half the recipe" }).click();
  await expect(list, "half of the recipe, not of the double").toContainText("150 g Chicken breast");
  await sizes.getByRole("button", { name: "The recipe as written" }).click();
  await expect(list).toContainText("300 g Chicken breast");
  await double.click();
  await expect(list).toContainText("600 g Chicken breast");
  expect(saved()).toBe(before);

  await page.goto(`/cook/${id("sat-dinner")}?page=ingredients&${DS}`);
  await expect(list).toContainText("300 g Chicken breast");
  await page.goto(`/?${DS}`);
  const card = page.locator(`[data-meal-card="${id("wed-dinner")}"]`);
  await expect(async () => {
    const toggle = card.locator("[data-meal-toggle]");
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  await expect(card).toContainText("300 g");
  await expect(sizes).toHaveCount(0);
  await page.goto(`/?view=recipes&${DS}`);
  await page.locator('[role="option"][aria-selected="true"]').click();
  await expect(page.getByRole("dialog").getByRole("textbox", { name: "Amount" }).first()).toBeVisible();
  await expect(sizes).toHaveCount(0);
});

test("R15-8 on the smallest phone the sizes fit, and a long list still scrolls above them", async ({ page }) => {
  sql(`insert into ingredients (recipe_id, raw, name, quantity, unit, position, selected) select ${recipeOf("wed-dinner")}, n || '0 g extra ' || n, 'extra ' || n, n * 10, 'g', 20 + n, true from generate_series(1, 14) n`);
  await page.setViewportSize({ width: 320, height: 568 });
  await pinClock(page);
  await page.goto(`/cook/${sql("select id from plan_meals where plan_key = 'wed-dinner'")}?page=ingredients&${DS}`);
  const sizes = page.getByRole("group", { name: "Change all amounts" });
  await expect(sizes.getByRole("button", { name: "Four times the recipe" })).toBeInViewport({ ratio: 1 });
  const [box, list] = [(await sizes.boundingBox())!, page.getByRole("region", { name: "Ingredients" })];
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await list.evaluate((e) => e.scrollHeight > e.clientHeight && e.getBoundingClientRect().height > 100)).toBe(true);
});

test("R15-9 Claude hears Figg's numbers, and the preview adds up with them, not with Claude's guesses", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const tacos = recipeOf("wed-dinner");
  sql(`update recipes set calories = 777, protein_g = 55 where id = ${tacos}`);
  sql("update plan_meals set status = 'done' where plan_key = 'wed-dinner'");
  sql(`insert into cooks (recipe_id) values (${tacos})`);
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/- Black bean and sweet potato tacos: 777 \/ 55 \/ .* makes \d/);
  await page.getByRole("button", { name: /paste/i }).first().click();
  const reply = JSON.stringify({ format: "recipe-box/week@1", week_of: "2026-12-21", meals: [meal("mon-dinner", "dinner", "Black Bean & Sweet-Potato Taco")], groceries: [] });
  await page.getByRole("textbox", { name: "Claude's reply" }).fill(reply);
  await expect(page.getByText(/777 kcal · 55 g protein/)).toBeVisible();
  await expect(page.getByText(/999 kcal/)).toHaveCount(0);
});
