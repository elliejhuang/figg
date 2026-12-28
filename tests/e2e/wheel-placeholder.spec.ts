// U14: a recipe with no photo shows a clear stand-in on the wheel, not a 1.8:1 grey ghost of a letter.
// The stand-in has been the icon's fig, half faded, since Dec 26 (PR 43 and 45); it was an initial before.
import { expect, test } from "@playwright/test";
import { DS, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed()); // other tests give every recipe a photo

test("U14 every recipe without a photo shows the whole fig on the wheel, and no letter", async ({ page }) => {
  await page.goto(`/?view=recipes&${DS}`);
  await expect(page.getByRole("option", { selected: true })).toBeVisible();
  const bare = page.locator('[role="option"]:not(#wheel-add)').filter({ hasNot: page.locator("img") });
  expect(await bare.count()).toBeGreaterThan(0);
  expect(sandboxQuery("select count(*) from recipes where image_url is null")).not.toBe("0");
  for (const o of await bare.all()) {
    await expect(o).toHaveText("");
    const fig = o.locator('[data-fig="photo"]');
    await expect(fig).toHaveCount(1);
    const [f, b] = await o.evaluate((el) => [el.querySelector('[data-fig="photo"]')!, el].map((e) => e.getBoundingClientRect().width));
    expect(f / b, "fills most of its plate").toBeGreaterThan(0.5);
  }
});
