/**
 * Ellie, 2026-12-30: "Make it more clear when smthg is one vs 2 servings. Default should be 1? If I put it in 2 can u divide
 * the amounts so it shows 1." and "when you press an ingredient from that page, it should cross it off. And then you can tap
 * again to uncross it." The tacos are 300 g chicken, 300 g broccoli, 15 ml soy sauce (1 tbsp) and 2 cloves garlic.
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery as sql, watchErrors, weekTab } from "./helpers";

const SHOTS = process.env.SHOTS;
test.beforeEach(() => reseed());
test.afterAll(() => reseed());

const recipe = () => sql("select recipe_id from plan_meals where plan_key = 'wed-dinner'");
const meal = () => sql("select id from plan_meals where plan_key = 'wed-dinner'");
const saved = () => sql(`select string_agg(raw, ';' order by position) from ingredients where recipe_id = ${recipe()}`);
const makes = (n: number) => sql(`update recipes set servings = ${n} where id = ${recipe()}`);
const ing = (page: Page) => page.getByRole("region", { name: "Ingredients" });
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test("R18-1 a recipe for 2 shows the amounts for 1 on its card, and says so", async ({ page }) => {
  makes(2);
  const before = saved();
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const card = page.locator(`[data-meal-card="${meal()}"]`);
  const toggle = card.locator("[data-meal-toggle]");
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  await expect(card.locator("[data-servings]")).toHaveText("For 1 serving · recipe makes 2");
  await expect(card.getByRole("tabpanel")).toContainText("150 g");
  await expect(card.getByRole("tabpanel")).not.toContainText("300 g");
  await card.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 60));
  await shot(page, "servings-card");
  await card.getByRole("tab", { name: "Steps" }).click();
  await expect(card.locator("[data-servings]")).toHaveText("Steps are for all 2 servings");
  expect(saved()).toBe(before);
});

test("R18-2 cooking opens at 1 serving, and the whole recipe is one tap away, in its own amounts", async ({ page }) => {
  makes(3);
  const before = saved();
  await pinClock(page);
  await page.goto(`/cook/${meal()}?page=ingredients&${DS}`);
  const sizes = page.getByRole("group", { name: "Servings to make" });
  await expect(sizes.getByRole("button", { name: "1 serving", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sizes).toContainText("For 1 serving · recipe makes 3");
  await expect(ing(page)).toContainText("100 g Chicken breast");
  await shot(page, "servings-cooking");
  const steps = page.getByRole("group", { name: "Steps", exact: true });
  await expect(steps.getByRole("heading")).toContainText("for all 3 servings");
  const all = sizes.getByRole("button", { name: "3 servings" });
  await expect(async () => {
    await all.click();
    await expect(all).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
  await expect(ing(page)).toContainText("300 g Chicken breast");
  await expect(sizes.getByText(/^For/)).toHaveText("For 3 servings");
  await expect(steps.getByRole("heading")).not.toContainText("servings");
  await page.reload();
  await expect(ing(page), "kept when she steps out and back").toContainText("300 g Chicken breast");
  expect(saved()).toBe(before);
});

test("R18-3 a tap crosses an ingredient off, another uncrosses it, and it's kept", async ({ page }) => {
  const errors = watchErrors(page);
  await pinClock(page);
  await page.goto(`/cook/${meal()}?page=ingredients&${DS}`);
  const chicken = ing(page).getByRole("button", { name: /Chicken breast/ });
  await expect(async () => {
    if ((await chicken.getAttribute("aria-pressed")) !== "true") await chicken.click();
    await expect(chicken).toHaveAttribute("aria-pressed", "true", { timeout: 500 });
  }).toPass();
  await expect(chicken.locator("[data-line]")).toHaveCSS("text-decoration-line", "line-through");
  await ing(page).getByRole("button", { name: /Garlic/ }).click();
  await shot(page, "crossed-off");
  await page.getByRole("group", { name: "Servings to make" }).getByRole("button", { name: "2 servings" }).click();
  await expect(chicken, "still crossed at another size").toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(chicken).toHaveAttribute("aria-pressed", "true");
  await chicken.click();
  await expect(chicken).toHaveAttribute("aria-pressed", "false");
  await expect(chicken.locator("[data-line]")).toHaveCSS("text-decoration-line", "none");
  expect((await chicken.locator("xpath=..").boundingBox())!.height).toBeGreaterThanOrEqual(42);
  expect(errors).toEqual([]);
});

test("R18-4 on the recipe, 2 servings halves what's shown; an edit there is saved for the whole recipe", async ({ page }) => {
  sql(`insert into list_recipes (list_id, recipe_id) select l.id, ${recipe()} from lists l where l.name = 'Rotation' on conflict do nothing`);
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await page.goto(`/recipes/${recipe()}?${DS}`);
  const more = page.getByRole("button", { name: "More servings" });
  await expect(page.locator("[data-servings]")).toHaveText("For 1 serving");
  await expect(async () => {
    if (await page.getByText("300 g").count()) await more.click();
    await expect(page.locator("[data-servings]")).toHaveText("For 1 serving · recipe makes 2", { timeout: 500 });
  }).toPass();
  await expect(page.getByText("150 g").first()).toBeVisible();
  await expect.poll(saved).toContain("300 g");
});

test("R18-5 editing in the recipe sheet: untouched words stay, a typed amount is for 1", async ({ page }) => {
  makes(2);
  const lines = saved;
  const before = lines();
  await pinClock(page);
  // Made meals open their recipe from History.
  sql("update plan_meals set status = 'done', acted_at = now() where plan_key = 'wed-dinner'");
  await page.goto(`/?${DS}`);
  const history = await weekTab(page, "History");
  await history.getByRole("button", { name: /^Black bean/ }).first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.locator("[data-servings]")).toHaveText("For 1 serving · recipe makes 2");
  await shot(page, "servings-sheet");
  const amount = sheet.getByRole("textbox", { name: "Amount" }).first();
  await amount.fill("90 g");
  await amount.press("Enter");
  await expect.poll(lines).toMatch(/^180 g /);
  expect(lines().split(";").slice(1), "the others as they were").toEqual(before.split(";").slice(1));
});
