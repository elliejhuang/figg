/** Ellie, Dec 29: "a slider of like showing how much new recipes you want to try versus old ones". Dec 30: a plate cut in slices for its handle. */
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
const slices = (page: Page) => page.locator('[data-new-share] [data-slice="true"]');
/** A spot on the line, `percent` of the way along it. */
async function spot(page: Page, percent: number) {
  const line = page.locator("[data-new-share] [data-track]");
  await line.scrollIntoViewIfNeeded();
  const box = (await line.boundingBox())!;
  return { x: box.x + (box.width * percent) / 100, y: box.y + box.height / 2 };
}

test("dragging the plate serves its slices, and the percent is kept and goes to Claude", async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  await expect(slider(page)).toHaveValue("30");
  await expect(slices(page)).toHaveCount(3);

  const [from, to] = [await spot(page, 30), await spot(page, 70)];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await expect(slices(page)).toHaveCount(7);
  await page.mouse.up();
  await expect(slider(page)).toHaveValue("70");
  await expect(page.getByText("70% new", { exact: true })).toBeVisible();
  await page.waitForTimeout(400);

  await page.reload();
  await expect(slider(page)).toHaveValue("70");
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect(page.getByRole("textbox", { name: "Claude's reply" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("New recipes: 70%.");
  expect(errors).toEqual([]);
});

test("a tap sends the plate there, and the arrow keys move it too", async ({ page }) => {
  await open(page);
  const there = await spot(page, 90);
  await page.touchscreen.tap(there.x, there.y);
  await expect(slider(page)).toHaveValue("90");
  await slider(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "Everything new");
  await page.keyboard.press("Home");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "All old favorites");
  await expect(slices(page)).toHaveCount(0);
});

test("scrolling the page with a finger on the line doesn't move it", async ({ page }) => {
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

for (const width of [320, 390]) {
  test(`the ends say what they mean, and make way for the percent as it nears them, ${width}px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await open(page);
    await slider(page).focus();
    await page.keyboard.press("Home");
    for (let percent = 0; percent <= 100; percent += 10) {
      await expect(slider(page)).toHaveValue(String(percent));
      await page.waitForTimeout(350);
      const shown: { left: number; right: number; top: number; bottom: number }[] = [];
      for (const label of ["All favorites", `${percent}% new`, "All new"]) {
        const at = page.locator("[data-new-share]").getByText(label, { exact: true });
        const hidden = (await at.evaluate((e) => getComputedStyle(e).opacity)) === "0";
        // At the very ends, the end's own label says it all; next to one, the percent does.
        const near = label === "All new" ? percent > 70 && percent < 100 : percent > 0 && percent <= (width < 360 ? 40 : 30);
        expect(hidden, `${label} at ${percent}%`).toBe(label.includes("%") ? percent === 0 || percent === 100 : near);
        if (hidden) continue;
        // The words themselves, not the box they're centred in.
        shown.push(await at.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; }));
      }
      const card = (await page.locator("[data-new-share]").boundingBox())!;
      for (const [i, a] of shown.entries()) {
        expect(a.left, `inside the box at ${percent}%`).toBeGreaterThanOrEqual(card.x + 8);
        expect(a.right, `inside the box at ${percent}%`).toBeLessThanOrEqual(card.x + card.width - 8);
        for (const b of shown.slice(i + 1)) expect(b.left - a.right >= 6 || a.left - b.right >= 6 || b.top >= a.bottom || a.top >= b.bottom, `clear of each other at ${percent}%`).toBe(true);
      }
      await page.keyboard.press("ArrowRight");
    }
  });
}
