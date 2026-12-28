/**
 * Round 6e: clear bugs the personas hit on 2026-12-23 (overnight/ideas/personas). Screen half.
 * The sandbox week starts Monday Dec 14 with nothing marked, and the clock says Wednesday Dec 16, noon.
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, SANDBOX_TODAY, pinClock, reseed, sandboxQuery as sql } from "./helpers";

test.beforeEach(() => reseed());
test.afterAll(() => reseed());

const plan = async (page: Page) => {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
};
// The tab bar's voice button, which had to guess the meal, went on Dec 26 (PR 35). An open card's fig opens that card's meal.
const cookDate = async (page: Page, date: string) => {
  const id = sql(`select id from plan_meals where date = '${date}' and status = 'queued' order by position, id limit 1`);
  const card = page.locator(`article[data-meal-card="${id}"]`);
  await card.locator("[data-meal-toggle]").click();
  const fig = page.getByRole("link", { name: "Start cooking" });
  await expect(fig).toHaveCount(1);
  const href = (await fig.getAttribute("href"))!;
  expect(href.match(/\/cook\/(\d+)/)![1]).toBe(id);
  return sql(`select date from plan_meals where id = ${href.match(/\/cook\/(\d+)/)![1]}`);
};

test("cooking opens the meal whose card is open, not another day's; nothing else on Plan opens it", async ({ page }) => {
  await plan(page);
  await expect(page.locator('a[href*="/cook/"]')).toHaveCount(0);
  expect(await cookDate(page, SANDBOX_TODAY)).toBe(SANDBOX_TODAY);
  // Opening another card moves the button to it.
  expect(await cookDate(page, "2026-12-18")).toBe("2026-12-18");
});
test("with nothing left today, the next meal and an earlier one left behind each open themselves", async ({ page }) => {
  sql(`update plan_meals set status = 'done' where date = '${SANDBOX_TODAY}' and status = 'queued'`);
  await plan(page);
  expect(await cookDate(page, "2026-12-17")).toBe("2026-12-17");
  sql(`update plan_meals set status = 'done' where date >= '${SANDBOX_TODAY}' and status = 'queued'`);
  await page.reload();
  await expect(page.locator("article").first()).toBeVisible();
  expect(await cookDate(page, "2026-12-14")).toBe("2026-12-14");
});
// Retired: "Swap never offers to trade with a day that has gone by". Ellie asked to swap for any lunch this week; R5-4 checks that.
test("a grocery typed as 'basmati rice, 2 kg' keeps its 2 kg", async ({ page }) => {
  await pinClock(page);
  const id = sql("select grocery_list_id from plan_weeks order by id desc limit 1");
  await page.goto(`/groceries?list=${id}&${DS}`);
  const add = page.getByLabel("Add to list");
  await add.fill("basmati rice, 2 kg");
  await add.press("Enter");
  await expect.poll(() => sql("select name || '|' || quantity || '|' || unit from grocery_items where name ilike '%basmati%'")).toMatch(/^basmati rice\|2\|(kg|kilograms?)$/);
  await add.fill("limes, for the tacos");
  await add.press("Enter");
  await expect.poll(() => sql("select count(*) from grocery_items where name ilike 'limes%' and quantity is null")).toBe("1");
});
