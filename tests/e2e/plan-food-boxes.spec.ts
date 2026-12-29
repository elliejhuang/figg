/**
 * Ellie, Dec 28: Food I like and Food I avoid "feel like they should be text boxes, not text lines", then "do the text
 * boxes on plan next week too".
 */
import { expect, test, type Locator } from "@playwright/test";
import { DS, pinClock, reseed } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  reseed();
  await pinClock(page);
});

/** Where something is, once it's on the page to stay. */
async function place(at: Locator) {
  let box = await at.boundingBox();
  await expect.poll(async () => (box = await at.boundingBox())).not.toBeNull();
  return box!;
}

test("Plan next week has the same food boxes, and what's typed in one is there on Edit profile", async ({ page }) => {
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await page.getByRole("button", { name: "About me", exact: true }).click();
  const about = page.locator("[data-about]");
  for (const [label, hint] of [["Food I like", "Meals, flavors, ingredients"], ["Food I avoid", "Allergies, or things you just don’t like"]]) {
    const box = about.getByRole("textbox", { name: label });
    await expect(box).toHaveCSS("background-color", "rgb(245, 245, 247)");
    await expect(box).toHaveAttribute("placeholder", hint);
    const before = await place(box);
    expect(before.height).toBeGreaterThanOrEqual(80);
    // As wide as the card, less its 20px sides.
    expect(before.width).toBe(310);
    await box.fill(`${label}: ${"salmon, squash, feta. ".repeat(8)}`.trim());
    await expect.poll(async () => (await place(box)).height).toBeGreaterThan(before.height);
  }
  // Nothing in the card sits on the line above Recipe history.
  const [avoid, history] = [await place(about.getByRole("textbox", { name: "Food I avoid" })), await place(about.getByRole("button", { name: /^Recipe history/ }))];
  expect(history.y - (avoid.y + avoid.height)).toBeGreaterThanOrEqual(16);
  await page.waitForTimeout(1200); // saves a moment after the last key
  await page.goto(`/account?${DS}`);
  await expect(page.getByRole("textbox", { name: "Food I avoid" })).toHaveValue(/^Food I avoid: salmon/);
});
