/** Ellie, Dec 27: notes for next time, changing a recipe before it goes on the wheel, and a grid of every meal made. */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery as sql } from "./helpers";

test.beforeEach(async ({ page }) => {
  reseed();
  await pinClock(page);
});

const made = (key: string, extra = "") => sql(`update plan_meals set status = 'done'${extra} where plan_key = '${key}'`);
const madeIt = async (page: Page, title: string) => {
  const card = page.locator("article").filter({ hasText: title }).first();
  await card.getByRole("button", { name: "Made it" }).press("Enter");
  return page.getByRole("dialog", { name: "Cooked" });
};
const tiles = (page: Page) => page.locator("[data-made]");

test("the note from last time shows on the open card and in the recipe", async ({ page }) => {
  made("mon-snack", ", note = 'Ripe pear next time'");
  await page.goto(`/?${DS}`);
  const card = page.locator("article").filter({ hasText: "Cottage cheese and pear" }).first();
  await expect(card.locator("[data-last-note]")).toBeHidden();
  await card.locator("[data-meal-toggle]").click();
  await expect(card.locator("[data-last-note]")).toHaveText(/Your note from Dec 14\s*Ripe pear next time/);
  // A dish she hasn't written about has none.
  await expect(page.locator("article").filter({ hasText: "Black bean" }).first().locator("[data-last-note]")).toHaveCount(0);
});

test("the recipe can be changed from the rating sheet, and is then offered to the wheel", async ({ page }) => {
  await page.goto(`/?${DS}`);
  const sheet = await madeIt(page, "Cottage cheese and pear");
  await sheet.getByRole("radio", { name: "3 stars" }).click();
  await sheet.getByLabel("Note").fill("Less pear");
  await sheet.getByRole("button", { name: "Change the recipe" }).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  await recipe.getByRole("tab", { name: "Steps" }).click();
  await expect(recipe.getByText("Slice pear over cottage cheese.")).toBeVisible();
  // Escape closes only the recipe; the rating and the note are still there.
  await page.keyboard.press("Escape");
  await expect(recipe).toHaveCount(0);
  await expect(sheet.getByLabel("Note")).toHaveValue("Less pear");
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet.getByRole("heading", { name: "Add it to your wheel?" })).toBeVisible();
  await sheet.getByRole("button", { name: "Not now" }).click();
  await expect(sheet).toHaveCount(0);
  expect(sql("select rating || note from plan_meals where rating is not null")).toBe("3Less pear");
  expect(sql("select count(*) from list_recipes")).toBe("0");
});

test("an ingredient changed from the rating sheet is saved", async ({ page }) => {
  await page.goto(`/?${DS}`);
  const sheet = await madeIt(page, "Cottage cheese and pear");
  await sheet.getByRole("button", { name: "Change the recipe" }).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  const field = recipe.getByRole("textbox", { name: "Amount" }).first();
  await field.fill("120 g");
  await field.press("Enter");
  await expect.poll(() => sql("select count(*) from ingredients where raw like '120 g cottage cheese%'")).toBe("1");
});

test("a low rating isn't offered to the wheel, even after a look at the recipe", async ({ page }) => {
  await page.goto(`/?${DS}`);
  const sheet = await madeIt(page, "Cottage cheese and pear");
  await sheet.getByRole("radio", { name: "2 stars" }).click();
  await sheet.getByRole("button", { name: "Change the recipe" }).click();
  await page.getByRole("dialog", { name: "Cottage cheese and pear" }).getByRole("button", { name: "Close" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toHaveCount(0);
});

test("the profile shows every time a meal was made, each with its own photo", async ({ page }) => {
  made("mon-snack", ", rating = 5");
  made("tue-dinner");
  // Made again: the same recipe on another day.
  sql(`insert into plan_meals (week_id, recipe_id, plan_key, date, period, position, title, status) select week_id, recipe_id, 'again', '2026-12-16', period, 0, title, 'done' from plan_meals where plan_key = 'mon-snack'`);
  sql(`insert into photos (recipe_id, storage_path, url, is_cover, plan_meal_id) select recipe_id, 'x', case plan_key when 'again' then '/vercel.svg' else '/next.svg' end, plan_key <> 'again', id from plan_meals where plan_key in ('mon-snack', 'again')`);
  sql("update plan_meals set status = 'skipped' where plan_key = 'mon-lunch'");
  await page.goto(`/?${DS}`);
  await page.getByRole("link", { name: "Your meals" }).click();
  await expect(page.getByRole("heading", { name: "Your meals" })).toBeVisible();
  await expect(page.getByText("3 made")).toBeVisible();
  await expect(tiles(page)).toHaveText([/Cottage cheese and pear\s*Dec 16/, /Chicken and broccoli\s*Dec 15/, /Cottage cheese and pear\s*Dec 14/]);
  await expect(tiles(page).nth(0).locator("img")).toHaveAttribute("src", "/vercel.svg");
  await expect(tiles(page).nth(2).locator("img")).toHaveAttribute("src", "/next.svg");

  await tiles(page).nth(0).click();
  await page.getByRole("radio", { name: "2 stars" }).click();
  await page.getByLabel("Note").fill("Too sweet");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(tiles(page).nth(0).getByRole("img", { name: "2 out of 5 stars" })).toBeVisible();
  // The first time keeps its own rating.
  await expect(tiles(page).nth(2).getByRole("img", { name: "5 out of 5 stars" })).toBeVisible();
});

test("a photo added in the grid is sent with the meal it's of", async ({ page }) => {
  made("mon-snack");
  const id = sql("select id from plan_meals where plan_key = 'mon-snack'");
  let body = "";
  await page.route("**/api/photos", (r) => {
    body = r.request().postDataBuffer()!.toString("latin1");
    return r.fulfill({ json: { photos: [{ url: "/vercel.svg" }] } });
  });
  await page.goto(`/profile?${DS}`);
  await tiles(page).first().click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("dialog").getByRole("button", { name: "Change photo" })).toBeVisible();
  expect(body).toMatch(new RegExp(`name="mealId"\\s+${id}\\s`));
});

test("with nothing made yet, the profile says what will be there", async ({ page }) => {
  await page.goto(`/profile?${DS}`);
  await expect(page.getByText("Meals you make show up here.")).toBeVisible();
});
