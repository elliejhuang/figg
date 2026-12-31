/**
 * Ellie, Dec 29: "I want to be able to tell which recipes are from my wheel already and maybe see the photo if it's a repeat meal
 * but without messing up the symmetry of the cards", then the plate "left of the title" with the meal and time labels gone.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery as sql, watchErrors } from "./helpers";

test.beforeEach(() => {
  reseed();
  saveToWheel(recipeOf("mon-dinner")); // black bean tacos, most of the week's dinners
});

const RED = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2220%22 height=%2220%22%3E%3Crect width=%2220%22 height=%2220%22 fill=%22%23c33%22/%3E%3C/svg%3E";
const id = (key: string) => sql(`select id from plan_meals where plan_key = '${key}'`);
const recipeOf = (key: string) => sql(`select recipe_id from plan_meals where plan_key = '${key}'`);
const card = (page: Page, key: string) => page.locator(`[data-meal-card="${id(key)}"]`);
const plate = (c: Locator) => c.locator("[data-meal-plate]");
const photo = (recipe: string) => sql(`insert into photos (recipe_id, storage_path, url, is_cover) values (${recipe}, 'x', '${RED}', true)`);
const saveToWheel = (recipe: string) => {
  sql("insert into lists (name, owner_id) select 'Rotation', 1 where not exists (select 1 from lists where name = 'Rotation')");
  sql(`insert into list_recipes (list_id, recipe_id) select id, ${recipe} from lists where name = 'Rotation'`);
};

async function plan(page: Page) {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
}

test("every card has the same plate in the same place, and no meal or time label", async ({ page }) => {
  await plan(page);
  const at = await page.locator("article").evaluateAll((all) =>
    all.map((a) => {
      const [c, p, t] = [a, a.querySelector("[data-meal-plate]")!, a.querySelector("[data-meal-title]")!].map((e) => e.getBoundingClientRect());
      return { plate: [p.x - c.x, p.y - c.y, p.width, p.height].map(Math.round).join(), title: Math.round(t.x - c.x), clear: t.x >= p.right };
    }),
  );
  expect(at.length).toBeGreaterThan(5);
  expect(new Set(at.map((a) => a.plate))).toEqual(new Set(["20,20,76,76"]));
  expect(new Set(at.map((a) => a.title)).size).toBe(1);
  expect(at.every((a) => a.clear)).toBe(true);
  const kinds = await page.locator("[data-meal-plate]").evaluateAll((all) => all.map((p) => p.getAttribute("data-meal-plate")));
  expect(new Set(kinds)).toEqual(new Set(["wheel", "new"]));
  await expect(page.locator("article").getByText(/^\d+ min$|· \d+ min/)).toHaveCount(0);
  const word = page.locator("article").first().getByText(/^(Breakfast|Lunch|Snack|Dinner|Dessert)/).first();
  expect((await word.boundingBox())!.width).toBeLessThanOrEqual(1); // for VoiceOver only
});

test("the ingredients line up under the title", async ({ page }) => {
  await plan(page);
  const c = card(page, "wed-dinner");
  const [title, name] = [await c.locator("[data-meal-title]").boundingBox(), await c.locator("ul li span:nth-child(2)").first().boundingBox()];
  expect(Math.abs(title!.x - name!.x)).toBeLessThanOrEqual(1);
});

test("a dish on the wheel shows the wheel's own photo and plate, even when the plan has its own copy of the recipe", async ({ page }) => {
  const errors = watchErrors(page);
  const wheel = recipeOf("mon-dinner");
  photo(wheel);
  sql(`update recipes set plate = 'cherries' where id = ${wheel}`);
  // What plans before Dec 26 did: the same dish again, as another recipe.
  sql(`insert into recipes (title, owner_id, tags, meal_periods, plate) select title, owner_id, '{meal plan}', meal_periods, 'waves' from recipes where id = ${wheel}`);
  sql(`update plan_meals set recipe_id = (select max(id) from recipes) where plan_key = 'thu-dinner'`);
  expect(recipeOf("thu-dinner")).not.toBe(wheel);
  await plan(page);
  for (const key of ["mon-dinner", "thu-dinner"]) {
    const p = plate(card(page, key));
    await expect(p).toHaveAttribute("data-meal-plate", "wheel");
    await expect(p.locator("img")).toHaveAttribute("src", RED);
    await expect(p.locator("[data-plate]")).toHaveAttribute("data-plate", "cherries");
    await expect(card(page, key).locator("[data-meal-toggle]")).toHaveAccessibleName(/on your wheel/);
  }
  expect(errors).toEqual([]);
});

test("a new meal has its meal's icon on a plain plate, even if it has a photo; a wheel dish without one has the faded fig", async ({ page }) => {
  photo(recipeOf("fri-lunch"));
  await plan(page);
  const fresh = plate(card(page, "fri-lunch"));
  await expect(fresh).toHaveAttribute("data-meal-plate", "new");
  await expect(fresh.locator("[data-food-icon]")).toHaveAttribute("data-food-icon", "lunch");
  await expect(fresh.locator("img, [data-plate]")).toHaveCount(0);
  await expect(card(page, "fri-lunch").locator("[data-meal-toggle]")).not.toHaveAccessibleName(/on your wheel/);
  const bare = plate(card(page, "wed-dinner"));
  await expect(bare.locator("[data-plate]")).toHaveCount(1);
  await expect(bare.locator('[data-fig="photo"]')).toHaveCount(1);
});

test("a swap changes the plate straight away", async ({ page }) => {
  const noodles = sql("select id from recipes where title = 'Spicy peanut noodles'");
  photo(noodles);
  saveToWheel(noodles);
  await plan(page);
  const c = card(page, "fri-lunch");
  await expect(plate(c)).toHaveAttribute("data-meal-plate", "new");
  // The save is held back, so what shows is the card's own doing.
  await page.route("**/*", async (r) => {
    if (r.request().method() === "POST") await new Promise((ok) => setTimeout(ok, 5000));
    await r.continue().catch(() => {});
  });
  await c.locator('[data-card-action="swap"]').press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: /Spicy peanut noodles/ }).click();
  await expect(c.locator("[data-meal-title]")).toHaveText("Spicy peanut noodles", { timeout: 3000 });
  await expect(plate(c)).toHaveAttribute("data-meal-plate", "wheel", { timeout: 1000 });
  await expect(plate(c).locator("img")).toHaveAttribute("src", RED, { timeout: 1000 });
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

for (const width of [320, 390])
  test(`a long name at ${width}px: the plate stays level with its top and nothing touches`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    sql("update plan_meals set title = 'Chicken cutlet with roasted carrots and sweet potato' where plan_key = 'wed-dinner'");
    await plan(page);
    const c = card(page, "wed-dinner");
    await c.locator("[data-meal-toggle]").click();
    const fig = c.getByRole("link", { name: "Start cooking" });
    await expect(fig).toBeVisible();
    await page.waitForTimeout(500);
    const box = async (l: Locator) => (await l.boundingBox())!;
    const [a, p, t, tabs, f] = [await box(c), await box(plate(c)), await box(c.locator("[data-meal-title]")), await box(c.getByRole("tablist")), await box(fig)];
    expect(Math.round(p.y - a.y)).toBe(20);
    expect(Math.round(p.width)).toBe(width < 360 ? 56 : 76);
    expect(t.x).toBeGreaterThanOrEqual(p.x + p.width + 8);
    expect(t.x + t.width).toBeLessThanOrEqual(a.x + a.width - 19);
    // The fig that starts cooking is in the bottom right corner, under everything, since Dec 30.
    expect(f.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
    expect(f.x + f.width).toBeLessThanOrEqual(a.x + a.width);
    expect(f.y + f.height).toBeLessThanOrEqual(a.y + a.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
