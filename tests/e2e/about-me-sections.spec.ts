/**
 * Ellie, Dec 27 (late): Plan next week's background "should be purple just because the button to get in there is purple";
 * goals "less pill-like and more like rectangular rounded"; the Apple Health heart in "the right shade", and section titles
 * that are clear; the recipes count not a pill, called "recipe history", with the delete line above a "connected toggle";
 * last week without "breakfast and how many minutes"; "a little plate" on the profile; and the meal's icon by "Recipes for".
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, openFig, pinClock, reseed, sandboxQuery as sql, watchErrors } from "./helpers";

const HEALTH = { data: { days: 28, weightLb: 138.2, weightAt: 1000, exerciseMinutes: 1000, steps: 200000, workouts: [] } };
const LILAC = "rgb(232, 216, 238)", WHITE = "rgb(255, 255, 255)";
const css = (l: Locator, key: string) => l.evaluate((e, k) => getComputedStyle(e).getPropertyValue(k), key);
const box = async (l: Locator) => (await l.boundingBox())!;

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  reseed();
  sql("update plan_meals set status = 'done', rating = 4 where plan_key in ('mon-breakfast', 'mon-lunch')");
  await pinClock(page);
});

async function week(page: Page, saved: object = {}) {
  await page.addInitScript(([s, h]) => {
    if (!localStorage.getItem("recipe-box:week-checkin@1")) localStorage.setItem("recipe-box:week-checkin@1", s as string);
    Object.assign(window, { __myTableNative: { readHealth: async () => h } });
  }, [JSON.stringify(saved), HEALTH] as const);
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await page.getByRole("button", { name: "About me", exact: true }).click();
  await page.waitForTimeout(450);
}
const history = (page: Page) => page.getByRole("button", { name: /^Recipe history/ });

test("Plan next week is purple, with white cards on it, and Plan is not", async ({ page }) => {
  await week(page);
  expect(await css(page.locator("body"), "background-color")).toBe(LILAC);
  expect(await css(page.locator("[data-about]"), "background-color")).toBe(WHITE);
  // Dinner's cards are this purple too, so they need the white behind them.
  const behind = await page.getByRole("article").first().evaluate((e) => {
    let at = e.parentElement;
    while (at && getComputedStyle(at).backgroundColor === "rgba(0, 0, 0, 0)") at = at.parentElement;
    return getComputedStyle(at!).backgroundColor;
  });
  expect(behind).toBe(WHITE);
  // Every word on the purple can be read (4.5 to 1).
  const faint = await page.evaluate(() => {
    const lum = (c: string) => { const [r, g, b] = c.match(/[\d.]+/g)!.map(Number).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const bad: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>("main *")) {
      if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) || !e.offsetParent) continue;
      let at: HTMLElement | null = e;
      while (at && getComputedStyle(at).backgroundColor === "rgba(0, 0, 0, 0)") at = at.parentElement;
      if (!at || getComputedStyle(at).backgroundColor !== "rgb(232, 216, 238)") continue;
      const [a, b] = [lum(getComputedStyle(e).color), lum("rgb(232, 216, 238)")].sort((x, y) => y - x);
      if ((a + 0.05) / (b + 0.05) < 4.5) bad.push(e.textContent!);
    }
    return bad;
  });
  expect(faint).toEqual([]);
  await page.getByRole("link", { name: "Back to meal plan" }).click();
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  expect(await css(page.locator("body"), "background-color")).toBe(WHITE);
});

test("chosen goals are rounded rectangles, not pills", async ({ page }) => {
  await week(page, { goals: ["Build muscle", "More energy"] });
  const tags = page.locator("[data-goal-tag]");
  await expect(tags).toHaveText(["Build muscle", "More energy"]);
  for (const tag of await tags.all()) {
    const r = parseFloat(await css(tag, "border-top-left-radius"));
    expect(r).toBeGreaterThanOrEqual(8);
    expect(r).toBeLessThan((await box(tag)).height / 2 - 2);
  }
});

test("section titles stand out from what's under them, all on one edge, with Apple Health's line under its value", async ({ page }) => {
  await week(page, { goals: ["Build muscle"], prefs: "Figs", avoid: "Cilantro" });
  await page.getByRole("switch", { name: "Apple Health" }).click();
  const about = page.locator("[data-about]");
  await expect(about.getByText("From Apple Health")).toHaveCount(2);
  const names = ["Goals", "Apple Health", "Activity", "Weight", "Food I like", "Food I avoid", "Recipe history"];
  const titles = names.map((n) => about.getByText(n, { exact: true }).first());
  const looks = await Promise.all(titles.map((t) => t.evaluate((e) => { const s = getComputedStyle(e); return `${s.fontSize} ${s.fontWeight} ${s.color} ${Math.round(e.getBoundingClientRect().left)}`; })));
  expect(new Set(looks).size, looks.join("; ")).toBe(1);
  expect(looks[0]).toContain(" 500 rgb(34, 34, 34) ");
  expect(await css(page.getByRole("textbox", { name: "Food I like" }), "font-weight")).toBe("400");
  for (const key of ["activity", "weight"]) {
    const row = about.locator(`[data-synced="${key}"]`);
    const from = row.getByText("From Apple Health");
    const value = key === "weight" ? row.getByText("138.2") : row.locator("[data-goal-tag]");
    const [v, f, heart, title] = [await box(value), await box(from), await box(from.locator("svg")), await box(row.getByText(key === "weight" ? "Weight" : "Activity", { exact: true }))];
    expect(f.y, `${key}: under the value`).toBeGreaterThanOrEqual(v.y + v.height - 1);
    expect(Math.abs(heart.x - title.x), `${key}: same edge as its title`).toBeLessThanOrEqual(1.5);
  }
});

test("the hearts are the Health icon's red to pink, and every one is drawn", async ({ page }) => {
  await week(page);
  await page.getByRole("switch", { name: "Apple Health" }).click();
  const hearts = page.locator("[data-health-heart]");
  await expect(hearts).toHaveCount(3);
  const fills = await hearts.evaluateAll((all) => all.map((svg) => {
    const id = svg.querySelector("path")!.getAttribute("fill")!.slice(5, -1);
    const from = document.getElementById(id);
    return from && svg.contains(from) ? [...from.querySelectorAll("stop")].map((s) => s.getAttribute("stop-color")) : null;
  }));
  for (const f of fills) expect([f?.[0], f?.at(-1)]).toEqual(["#ff314d", "#ff75b2"]);
});

test("Recipe history says how many, with the delete line above one connected toggle: All, or Recipes I've made", async ({ page }) => {
  const errors = watchErrors(page);
  await week(page);
  const count = history(page).locator("[data-count]");
  await expect(count).toHaveText("5"); // two made, and three that are only on the wheel
  expect(await css(count, "background-color")).toBe("rgba(0, 0, 0, 0)");
  await history(page).click();
  await page.waitForTimeout(400);
  const show = page.getByRole("group", { name: "Show" });
  const [all, made] = [show.getByRole("button", { name: "All", exact: true }), show.getByRole("button", { name: "Recipes I’ve made" })];
  await expect(show.getByRole("button")).toHaveCount(2);
  const [hint, track, a, m] = [await box(page.getByText("Deleting hides it from Claude, not your wheel.")), await box(show), await box(all), await box(made)];
  expect(hint.y + hint.height).toBeLessThanOrEqual(track.y);
  expect(Math.abs(a.x + a.width - m.x), "the halves touch").toBeLessThanOrEqual(1);
  expect(a.height).toBeGreaterThanOrEqual(44);
  expect(await css(show, "background-color")).toBe(LILAC);
  expect(await css(all.locator("[data-pill]"), "background-color")).toBe(WHITE);
  const cards = page.locator("[data-history] li");
  await expect(cards).toHaveCount(5);
  await made.click();
  await expect(made).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(2);
  await expect(count).toHaveText("5");
  await all.click();
  await expect(cards).toHaveCount(5);
  expect(errors).toEqual([]);
});

test("the toggle fits a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await week(page);
  await history(page).click();
  await page.waitForTimeout(400);
  const [track, last] = [await box(page.getByRole("group", { name: "Show" })), await box(page.getByRole("button", { name: "Recipes I’ve made" }))];
  expect(last.x + last.width).toBeLessThanOrEqual(track.x + track.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("last week's cards are just the item: no meal, no minutes", async ({ page }) => {
  await week(page);
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: /Breakfast|Lunch|\bmin\b/ })).toHaveCount(0);
  await expect(cards.first().getByRole("img", { name: "4 out of 5 stars" })).toBeVisible();
});

test("a plate picked on Edit profile goes round the photo there, on the profile and on Plan, and can come off", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await openFig(page);
  const plates = page.getByRole("radiogroup", { name: "Plate" });
  await expect(plates.getByRole("radio", { name: "No plate" })).toBeChecked();
  await expect(plates.getByRole("radio")).toHaveCount(10);
  const photo = page.locator("[data-profile-photo] [data-plate]");
  await expect(photo).toHaveCount(0);
  await plates.getByRole("radio", { name: "Cherries" }).click();
  await expect(photo).toHaveAttribute("data-plate", "cherries");
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page.locator("[data-profile-card] [data-plate]")).toHaveAttribute("data-plate", "cherries");
  await page.goto(`/?${DS}`);
  await expect(page.getByRole("link", { name: "Your profile" }).locator("[data-plate]")).toHaveAttribute("data-plate", "cherries");
  await page.goto(`/account?${DS}`);
  await openFig(page);
  await expect(plates.getByRole("radio", { name: "Cherries" })).toBeChecked();
  await plates.getByRole("radio", { name: "No plate" }).click();
  await expect(photo).toHaveCount(0);
  await page.reload();
  await openFig(page);
  await expect(plates.getByRole("radio", { name: "No plate" })).toBeChecked();
});

test("'Recipes for dinner' has dinner's icon, the same one as in the menu, and stays on one line", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`/?view=recipes&${DS}`);
  const title = page.getByRole("heading", { level: 1 });
  const trigger = title.getByRole("button");
  const art = (l: Locator) => l.locator("svg").first().evaluate((e) => e.innerHTML);
  for (const meal of ["breakfast", "lunch", "dinner", "snacks"]) {
    await trigger.click();
    const item = page.getByRole("menuitemradio", { name: meal });
    const icon = await art(item);
    await item.click();
    await expect.poll(() => art(trigger), meal).toBe(icon);
    expect((await box(title)).height, meal).toBeLessThan(60);
  }
});
