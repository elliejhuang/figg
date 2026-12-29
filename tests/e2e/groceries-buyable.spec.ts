// Ellie, Dec 29: "I want it in like the buyable amount."
import { expect, test } from "@playwright/test";
import { DS, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());

test("the plan's groceries show what to buy, and renaming one keeps its amount", async ({ page }) => {
  await page.goto(`/groceries?list=week&${DS}`);
  const list = page.locator("section");
  await expect(page.getByRole("checkbox", { name: "chicken breast, 3 lb" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "broccoli, 2 heads" })).toBeVisible();
  await expect(list).not.toContainText(/\d k?g\b/);

  const broccoli = page.locator('input[aria-label="Item"][value="broccoli"]');
  await broccoli.fill("broccolini");
  await page.getByLabel("Add to list").focus();
  await expect.poll(() => sandboxQuery("select name from grocery_items where name like 'broccolini%'")).toBe("broccolini, 600 g");
});

test("her own items stay the way she typed them", async ({ page }) => {
  await page.goto(`/groceries?list=week&${DS}`);
  const add = page.getByLabel("Add to list");
  await add.fill("200 g feta");
  await add.press("Enter");
  await expect(page.getByRole("listitem").filter({ hasText: "200 g" })).toBeVisible();
});
