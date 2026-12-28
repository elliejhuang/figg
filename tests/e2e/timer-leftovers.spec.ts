/**
 * Dec 28, overnight: what was left after PR #54 made a finished timer stay until it's dismissed.
 * Saying "cancel the timer" stops it, marking the meal made clears it, another meal's alert shows while cooking,
 * and a cooking screen left open lets go of it after half an hour, like everywhere else.
 */
import { expect, test, type Page } from "@playwright/test";
import { DS } from "./helpers";

const keyOf = (id: number) => `recipe-box:cook@1:${id}`;
const alarm = (page: Page) => page.getByRole("button", { name: "Dismiss timer" });
const banner = (page: Page) => page.getByRole("alert").filter({ hasText: "Time's up" });
const savedEnd = (page: Page, id: number) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").timerEnd ?? null, keyOf(id));

/** Keeps a timer for a meal that ends `inMs` from now (negative: it already has), before the page's own code runs. */
async function timer(page: Page, id: number, inMs: number, title = "Lemon chicken") {
  await page.addInitScript(
    ([k, ms, t]) => {
      if (sessionStorage.getItem(k as string)) return; // the first load only
      sessionStorage.setItem(k as string, "1");
      localStorage.setItem(k as string, JSON.stringify({ at: Date.now(), step: 1, timerEnd: Date.now() + (ms as number), title: t, ingredients: [] }));
    },
    [keyOf(id), inMs, title] as const,
  );
}

/** A microphone and voice that only record, so a test can say things. */
async function ears(page: Page) {
  await page.addInitScript(() => {
    const w = window as any;
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (X11; Linux x86_64) Chrome/120" });
    w.SpeechRecognition = class {
      onresult: any = null; onerror: any = null; onend: any = null;
      start() { w.__rec = this; }
      stop() { setTimeout(() => this.onend?.(), 0); }
      abort() {}
    };
    w.__emit = (text: string) => w.__rec.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: true })] });
    w.SpeechSynthesisUtterance = class { onend: any = null; onerror: any = null; constructor(public text: string) {} };
    Object.defineProperty(window, "speechSynthesis", { value: { speak(u: any) { setTimeout(() => u.onend?.(), 0); }, cancel() {} } });
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop() {} }] }) } });
  });
}
async function say(page: Page, text: string) {
  if (!(await page.evaluate(() => !!(window as any).__rec))) {
    await page.getByRole("button", { name: "Start listening" }).click();
    await page.waitForFunction(() => !!(window as any).__rec);
  }
  await page.evaluate((t) => (window as any).__emit(t), text);
}

for (const words of ["cancel the timer", "stop the timer"])
  test(`"${words}" stops one that has gone off`, async ({ page }) => {
    await ears(page);
    await timer(page, 0, -3000);
    await page.goto(`/cook/preview?${DS}`);
    await expect(alarm(page)).toBeVisible();
    await say(page, words);
    await expect(alarm(page)).toHaveCount(0);
    await expect(page.getByText("There's no timer running.")).toHaveCount(0);
    await expect.poll(() => savedEnd(page, 0)).toBeNull();
  });

test("asked how long is left, it says the timer is done, not that there isn't one", async ({ page }) => {
  await ears(page);
  await timer(page, 0, -3000);
  await page.goto(`/cook/preview?${DS}`);
  await expect(alarm(page)).toBeVisible();
  await say(page, "how much time is left");
  await expect(page.getByRole("group", { name: "Talk" })).toContainText(/timer is done/i);
  await expect(alarm(page)).toBeVisible();
});

test("with no timer at all, cancelling still says there isn't one", async ({ page }) => {
  await ears(page);
  await page.goto(`/cook/preview?${DS}`);
  await say(page, "cancel the timer");
  await expect(page.getByRole("group", { name: "Talk" })).toContainText("There's no timer running.");
});

test("another meal's alert shows while cooking, clear of the buttons, and goes when it's dismissed or cancelled", async ({ page }) => {
  await ears(page);
  await timer(page, 990, -3000, "Slow roasted tomatoes");
  await page.goto(`/cook/preview?${DS}`);
  await expect(banner(page)).toContainText("Slow roasted tomatoes");
  // It never sits on the way out, the page dots or the voice button.
  for (const name of ["Close voice mode", "Show Steps page", "Start listening"]) {
    const [a, b] = await Promise.all([banner(page).boundingBox(), page.getByRole(name === "Close voice mode" ? "link" : "button", { name }).boundingBox()]);
    expect(a!.y >= b!.y + b!.height || a!.y + a!.height <= b!.y, `alert covers ${name}`).toBe(true);
  }
  const words = (await page.getByText(/^Ask anything/).boundingBox())!;
  const a = (await banner(page).boundingBox())!;
  expect(a.y + a.height, "alert covers the words").toBeLessThanOrEqual(words.y);
  await banner(page).getByRole("button", { name: "Dismiss timer" }).click();
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => savedEnd(page, 990)).toBeNull();
});

test("\"cancel the timer\" reaches another meal's alert when this one has no timer", async ({ page }) => {
  await ears(page);
  await timer(page, 990, -3000, "Slow roasted tomatoes");
  await page.goto(`/cook/preview?${DS}`);
  await expect(banner(page)).toBeVisible();
  await say(page, "cancel the timer");
  await expect(banner(page)).toHaveCount(0);
  await expect.poll(() => savedEnd(page, 990)).toBeNull();
});

test("this meal's own alert isn't shown twice while cooking it", async ({ page }) => {
  await timer(page, 0, -3000);
  await page.goto(`/cook/preview?${DS}`);
  await expect(alarm(page)).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(alarm(page)).toHaveCount(1);
  await expect(banner(page)).toHaveCount(0);
});

test("a cooking screen left open lets go of it after half an hour", async ({ page }) => {
  await timer(page, 0, -(30 * 60_000 - 8000));
  await page.goto(`/cook/preview?${DS}`);
  await expect(alarm(page)).toBeVisible();
  await expect(alarm(page)).toHaveCount(0, { timeout: 20_000 });
  await expect.poll(() => savedEnd(page, 0)).toBeNull();
});

for (const [what, inMs] of [["clears its alert", -3000], ["leaves a timer that's still running alone", 10 * 60_000]] as const)
  test(`marking the meal made from Plan ${what}`, async ({ page }) => {
    await page.goto(`/deck-preview?${DS}`);
    const card = page.locator("[data-meal-card]").first();
    await expect(card).toBeVisible();
    const id = Number(await card.getAttribute("data-meal-card"));
    await timer(page, id, inMs);
    await page.reload();
    await expect(banner(page)).toHaveCount(inMs < 0 ? 1 : 0);
    await card.getByRole("button", { name: "Made it" }).press("Enter");
    await expect(page.getByRole("dialog", { name: "Cooked" })).toBeVisible();
    if (inMs < 0) {
      await expect(banner(page)).toHaveCount(0);
      await expect.poll(() => savedEnd(page, id)).toBeNull();
    } else {
      await page.waitForTimeout(1500);
      expect(await savedEnd(page, id)).not.toBeNull();
    }
  });
