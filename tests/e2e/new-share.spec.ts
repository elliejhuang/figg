/** Ellie, Dec 29: "a slider of like showing how much new recipes you want to try versus old ones, and kind of make it like a fun interaction". */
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
const slider = (page: Page) => page.getByRole("slider", { name: "New recipes next week" });
const painted = (page: Page) => page.locator('[data-new-share] [data-new="true"]');
/** A spot over the plates, `percent` of the way along them. */
async function spot(page: Page, percent: number) {
  const plates = page.locator("[data-new-share] [data-new]");
  await plates.first().scrollIntoViewIfNeeded();
  const [a, b] = [(await plates.first().boundingBox())!, (await plates.last().boundingBox())!];
  return { x: a.x + ((b.x + b.width - a.x) * percent) / 100, y: a.y + a.height / 2 };
}

test("dragging Figg turns the plates, and the percent is kept and goes to Claude", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await expect(slider(page)).toHaveValue("30");
  await expect(painted(page)).toHaveCount(3);

  const [from, to] = [await spot(page, 30), await spot(page, 70)];
  await page.mouse.move(from.x, from.y - 30);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y - 30, { steps: 12 });
  await expect(painted(page)).toHaveCount(7);
  await page.mouse.up();
  await expect(slider(page)).toHaveValue("70");
  await page.waitForTimeout(400);

  await page.reload();
  await expect(slider(page)).toHaveValue("70");
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect(page.getByRole("textbox", { name: "Claude's reply" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("New recipes: 70%.");
  expect(errors).toEqual([]);
});

test("a tap sends Figg there, and the arrow keys move it too", async ({ page }) => {
  await open(page);
  const there = await spot(page, 90);
  await page.touchscreen.tap(there.x, there.y);
  await expect(slider(page)).toHaveValue("90");
  await slider(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "Everything new");
  await page.keyboard.press("Home");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "All old favorites");
  await expect(painted(page)).toHaveCount(0);
});

test("scrolling the page with a finger on Figg doesn't move it", async ({ page }) => {
  await open(page);
  const at = await spot(page, 80);
  const before = await page.evaluate(() => scrollY);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y = 0) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: at.x, y }] });
  await touch("touchStart", at.y);
  for (let i = 1; i <= 10; i++) await touch("touchMove", at.y - i * 12);
  await touch("touchEnd");
  await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(before);
  await expect(slider(page)).toHaveValue("30");
});

test("nothing runs off a small phone at either end", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  for (const key of ["Home", "End"]) {
    await slider(page).focus();
    await page.keyboard.press(key);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
