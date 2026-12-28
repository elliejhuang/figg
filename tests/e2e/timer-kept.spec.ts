/**
 * Dec 27: a timer that had gone off while cooking was forgotten if the page reloaded before "Time's up" was tapped.
 * It now stays until it's dismissed, wherever she is, for the half hour a finished timer can ring.
 */
import { expect, test, type Page } from "@playwright/test";
import { DS } from "./helpers";

const KEY = "recipe-box:cook@1:0";
const alarm = (page: Page) => page.getByRole("button", { name: "Dismiss timer" });
const savedEnd = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").timerEnd ?? null, KEY);

/** Opens the cooking screen with a timer that ends `inMs` from now (negative: it already has). */
async function cook(page: Page, inMs: number) {
  await page.addInitScript(([k, ms]) => {
    const w = window as unknown as { __tones: number; AudioContext: unknown };
    w.__tones = 0;
    const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
    const node = (): object => ({ connect: node, start() { w.__tones++; }, stop() {}, type: "", frequency: param, gain: param });
    w.AudioContext = class { currentTime = 0; state = "running"; destination = {}; createOscillator = node; createGain = node; resume() { return Promise.resolve(); } close() { return Promise.resolve(); } };
    if (sessionStorage.getItem("put")) return; // the first load only
    sessionStorage.setItem("put", "1");
    localStorage.setItem(k as string, JSON.stringify({ at: Date.now(), step: 1, timerEnd: Date.now() + (ms as number), title: "Lemon chicken", ingredients: [] }));
  }, [KEY, inMs] as const);
  await page.goto(`/cook/preview?${DS}`);
}

test("a timer that goes off while cooking still says so, and rings, after a reload", async ({ page }) => {
  await cook(page, 4000);
  await expect(page.getByRole("button", { name: "Timer, tap for options" })).toBeVisible();
  await expect(alarm(page)).toBeVisible({ timeout: 10_000 });
  for (let i = 0; i < 2; i++) {
    await page.reload();
    await expect(alarm(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBeGreaterThan(0);
  }
});

test("once dismissed it stays gone, after a reload and on the other screens", async ({ page }) => {
  await cook(page, -3000);
  await alarm(page).click();
  await expect(alarm(page)).toHaveCount(0);
  await expect.poll(() => savedEnd(page)).toBeNull();
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(alarm(page)).toHaveCount(0);
  await page.goto(`/groceries?list=week&${DS}`);
  await page.waitForTimeout(2500);
  await expect(alarm(page)).toHaveCount(0);
});

test("leaving without dismissing it takes it along; dismissed there, it's gone from the cooking screen too", async ({ page }) => {
  await cook(page, -3000);
  await expect(alarm(page)).toBeVisible();
  await page.goto(`/groceries?list=week&${DS}`);
  const alert = page.getByRole("alert").filter({ hasText: "Time's up" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("Lemon chicken with feta quinoa");
  await alarm(page).click();
  await expect(alert).toHaveCount(0);
  await page.goto(`/cook/preview?${DS}`);
  await page.waitForTimeout(1500);
  await expect(alarm(page)).toHaveCount(0);
});

test("one that ended over half an hour ago is let go", async ({ page }) => {
  await cook(page, -31 * 60_000);
  await expect.poll(() => savedEnd(page)).toBeNull();
  await expect(alarm(page)).toHaveCount(0);
});
