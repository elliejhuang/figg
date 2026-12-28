/** Ellie, Dec 28: "a calendar view of the next week", with a way to say "I'm getting coffee this day, or this is going to be a really busy day". */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, watchErrors } from "./helpers";

test.beforeEach(async ({ page, context }) => {
  reseed();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await pinClock(page);
});

async function open(page: Page) {
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
}
const week = (page: Page) => page.getByRole("group", { name: "The week ahead" });
async function copied(page: Page) {
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect(page.getByRole("textbox", { name: "Claude's reply" })).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

test("marking days: seven to tap, each keeps what was said, through a reload and into the copy", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  const days = week(page).getByRole("button");
  await expect(days).toHaveCount(7);
  await expect(days.first()).toHaveAccessibleName("Monday, December 21");
  for (const d of await days.all()) {
    const box = (await d.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }

  await days.nth(1).click();
  await page.getByRole("button", { name: "Super busy", exact: true }).click();
  await expect(days.nth(1)).toHaveAccessibleName("Tuesday, December 22: Super busy");
  await days.nth(3).click();
  await page.getByRole("button", { name: "Coffee out", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Notes for Thursday" }), "nothing more is asked").toHaveCount(0);
  await page.getByRole("button", { name: "Other", exact: true }).click();
  await page.getByRole("textbox", { name: "Notes for Thursday" }).fill("Back by 3");
  await days.nth(3).click();
  await expect(page.getByRole("button", { name: "Coffee out", exact: true })).toBeHidden();
  await page.waitForTimeout(400);

  await page.reload();
  await expect(days.nth(3)).toHaveAccessibleName("Thursday, December 24: Coffee out, Back by 3");
  const text = await copied(page);
  expect(text).toContain("- Tuesday, Dec 22: really busy, so only super quick meals (10 minutes or less) or leftovers");
  expect(text).toContain("- Thursday, Dec 24: getting coffee out, so leave room for a drink and a small treat; Back by 3");
  expect(text).not.toContain("calendar connector");

  // Taking it back.
  await days.nth(1).click();
  await page.getByRole("button", { name: "Super busy", exact: true }).click();
  await expect(days.nth(1)).toHaveAccessibleName("Tuesday, December 22");
  expect(errors).toEqual([]);
});

test("Claude is asked to look at the calendar only when that's switched on", async ({ page }) => {
  await open(page);
  const calendar = page.getByRole("switch", { name: "Sync your calendar" });
  await expect(calendar).toHaveAttribute("aria-checked", "false");
  await calendar.click();
  expect(await copied(page)).toContain("look at my calendar for that week with your calendar connector. Only read it");
});

test("the days don't move the page as they load, and nothing runs off a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await week(page).getByRole("button").nth(6).click();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  for (const b of await page.getByRole("group", { name: "What's on Sunday" }).getByRole("button").all()) {
    expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  }
});
