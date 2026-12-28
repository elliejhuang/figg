import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());

const firstCard = (page: Page) => page.locator("article").first();

test("B5: a note written without a star rating is saved (on the recipe since Dec 27, PR 48)", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const id = (await firstCard(page).getAttribute("data-meal-card"))!;
  await firstCard(page).getByRole("button", { name: "Made it" }).press("Enter");
  const sheet = page.getByRole("dialog", { name: "Cooked" });
  await expect(sheet.getByRole("textbox")).toHaveCount(0);
  await sheet.getByRole("button", { name: "Any tweaks for next time?" }).click();
  await page.getByRole("textbox", { name: "Notes" }).fill("Too salty, halve the soy");
  await page.keyboard.press("Escape"); // closes the recipe only
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => sandboxQuery(`select r.notes from plan_meals m join recipes r on r.id = m.recipe_id where m.id = ${id}`)).toBe("Too salty, halve the soy");
  expect(sandboxQuery(`select status || '|' || coalesce(rating::text, 'none') from plan_meals where id = ${id}`)).toBe("done|none");
});

test("B6 (guard, not reproduced): tapping two swap options in a row leaves the screen and the server agreeing", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  // Lunch has an alternate and a rotation pick, so two options.
  const lunch = page.locator('article[aria-label^="Lunch:"]').first();
  await lunch.locator("[data-meal-toggle]").click();
  await lunch.getByRole("button", { name: "Swap" }).press("Enter");
  const options = page.getByRole("dialog").locator("ul button");
  await expect(options.nth(1)).toBeVisible();
  // Two taps inside the sheet's closing animation.
  await options.evaluateAll((els) => {
    (els[0] as HTMLElement).click();
    (els[1] as HTMLElement).click();
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.waitForTimeout(1200);
  const lunchTitle = () => page.locator('article[aria-label^="Lunch:"]').first().getAttribute("aria-label");
  const shown = await lunchTitle();
  await page.reload();
  expect(await lunchTitle()).toBe(shown);
});
