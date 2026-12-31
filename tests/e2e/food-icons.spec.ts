// Ellie, Dec 26: "little Fig style hand-drawn icons to represent, like, breakfast, lunch, snack, dinner, dessert".
import { expect, test } from "@playwright/test";
import { DS, pinClock } from "./helpers";

test("each new meal's card on Plan has its own meal's icon on its plate", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  // A meal on the wheel has its photo there instead: plan-plates.spec.ts.
  const cards = page.locator('article[data-meal-card]:has([data-meal-plate="new"])');
  await expect(cards.first()).toBeVisible();
  const seen = new Set<string>();
  for (const card of await cards.all()) {
    const meal = (await card.getAttribute("aria-label"))!.split(":")[0].toLowerCase();
    await expect(card.locator("[data-food-icon]")).toHaveCount(1);
    await expect(card.locator("[data-food-icon]")).toHaveAttribute("data-food-icon", meal);
    seen.add(meal);
  }
  expect(seen.size).toBeGreaterThan(2);
});

test("the Recipes menu has an icon for each meal, all lined up", async ({ page }) => {
  await page.goto(`/?view=recipes&${DS}`);
  await page.locator('h1 button[aria-haspopup="menu"]').click();
  const icons = page.getByRole("menuitemradio").locator("[data-food-icon]");
  await expect(icons).toHaveCount(4);
  expect(await icons.evaluateAll((all) => all.map((i) => i.getAttribute("data-food-icon")))).toEqual(["breakfast", "lunch", "dinner", "snack"]);
  expect(new Set(await icons.evaluateAll((all) => all.map((i) => Math.round(i.getBoundingClientRect().x)))).size).toBe(1);
});

// Ellie, Dec 30: "make the bottom icons match what we have today for like breakfast, lunch, snack, dinner".
test("the tab bar's icons sit on little plates of one size, with the meals' purple line", async ({ page }) => {
  await page.goto(`/?${DS}`);
  const bar = page.getByRole("navigation", { name: "Primary" });
  await expect(bar.locator("[data-food-icon]")).toHaveCount(3);
  const line = (name: string) => bar.locator(`[data-food-icon="${name}"]`).evaluate((e) => getComputedStyle(e.querySelector('path[stroke^="var"]')!).stroke);
  for (const name of ["plan", "recipes", "groceries"]) expect(await line(name)).toBe("rgb(93, 59, 102)");
  const plates = await bar.locator("[data-tab-plate]").evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(), t = e.closest("a")!.getBoundingClientRect(); return { w: r.width, h: r.height, y: r.y, off: r.x + r.width / 2 - (t.x + t.width / 2), inside: r.top >= t.top && r.bottom <= t.bottom, bg: getComputedStyle(e).backgroundColor }; }));
  expect(plates).toHaveLength(3);
  for (const p of plates) {
    expect([p.w, p.h, p.y]).toEqual([36, 36, plates[0].y]);
    expect(Math.abs(p.off)).toBeLessThan(1);
    expect(p.inside).toBe(true);
  }
  // The page you're on has its own plate colour, so it shows on the white pill.
  expect(plates.map((p) => p.bg)).toEqual(["rgb(251, 234, 194)", "rgb(253, 246, 238)", "rgb(253, 246, 238)"]);
});

test("each tab's word stays inside its pill, down to the narrowest phone", async ({ page }) => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    for (const [name, path] of [["groceries", `/groceries?list=week&${DS}`], ["recipes", `/?view=recipes&${DS}`]]) {
      await page.goto(path);
      const tab = page.locator(`[data-tab-bar] [data-pill="${name}"][aria-current="page"]`);
      await expect(tab).toBeVisible();
      const spill = await tab.evaluate((a) => {
        const range = document.createRange();
        range.selectNode([...a.childNodes].at(-1)!);
        const [t, b] = [range.getBoundingClientRect(), a.getBoundingClientRect()];
        // The letters stand about 2px above the line's bottom edge; that's where the round corner comes closest to them.
        const r = b.height / 2, up = b.bottom - (t.bottom - 2);
        const curve = r - Math.sqrt(r * r - (r - up) ** 2);
        return curve - (t.left - b.left);
      });
      expect(spill, `${name} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
