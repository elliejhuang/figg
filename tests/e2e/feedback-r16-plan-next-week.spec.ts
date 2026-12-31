/** Feedback round 16 (2026-12-27): Plan next week is a small plate, and a bigger button on the plan's last day. */
import { test, expect, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery as sql } from "./helpers";

test.beforeEach(() => reseed());

async function plan(page: Page, day?: string) {
  await pinClock(page, day);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
}
const link = (page: Page) => page.getByRole("link", { name: /Plan next week/ });
const reminder = (page: Page) => page.locator("[data-plan-reminder]");

test("R16-1 most days it's a small round plate that says its name to VoiceOver and opens the page", async ({ page }) => {
  await plan(page);
  await expect(reminder(page)).toHaveCount(0);
  await expect(link(page)).toHaveCount(1);
  const b = (await link(page).boundingBox())!;
  expect([b.width, b.height]).toEqual([44, 44]);
  await expect(link(page).locator('[data-plate="slices"]')).toBeVisible();
  await expect(link(page)).toHaveText("");
  await link(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
});

test("R16-2 the day before the last is still the small plate", async ({ page }) => {
  await plan(page, "2026-12-19");
  await expect(reminder(page)).toHaveCount(0);
});

test("R16-3 on the last day one bigger button takes its place, clear of what's around it", async ({ page }) => {
  await plan(page, "2026-12-20");
  await expect(link(page)).toHaveCount(1);
  await expect(reminder(page)).toContainText("Your week is almost over");
  await expect(reminder(page)).toContainText("Let’s make next week delicious");
  const plate = (await reminder(page).locator("[data-plate]").boundingBox())!;
  const title = (await page.getByRole("heading", { level: 1, name: "Plan" }).boundingBox())!;
  const tabs = (await page.getByRole("tablist", { name: "This week's meals" }).boundingBox())!;
  const b = (await reminder(page).boundingBox())!;
  expect(plate.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
  expect(tabs.y).toBeGreaterThanOrEqual(b.y + b.height + 16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await reminder(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
});

test("R16-4 the last day counts from the whole plan, even once its meals are skipped", async ({ page }) => {
  sql("update plan_meals set status = 'skipped' where status = 'queued' and date = '2026-12-20'");
  await plan(page, "2026-12-19");
  await expect(reminder(page)).toHaveCount(0);
});

test("R16-5 after the last day it says the week is over", async ({ page }) => {
  await plan(page, "2026-12-22");
  await expect(reminder(page)).toContainText("Your week is over");
});

test("R16-6 with nothing left to make, the reminder asks, and there's no card", async ({ page }) => {
  sql("update plan_meals set status = 'done' where status = 'queued'");
  await pinClock(page, "2026-12-20");
  await page.goto(`/?${DS}`);
  await expect(page.getByRole("heading", { name: "All caught up" })).toBeVisible();
  await expect(reminder(page)).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("link", { name: /Plan next week/ })).toHaveCount(1);
});
