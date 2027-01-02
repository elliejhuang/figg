/**
 * Feedback round 20 (2026-12-31), first part. Contract:
 *  Plan next week: the slider goes from "All favorites" to "All new", with the percent under the handle, in one line with
 *   them; an end's words fade out as it comes near, so nothing is ever drawn over anything.
 *  Plan: with no week ever, only the purple reminder, "Let’s plan your first week".
 *  History: "Skipped" is plain gray words. What can be done with a meal is a row of buttons ([data-history-actions]) with
 *   an icon each; the main one is filled fig purple.
 *  Recipes: an empty wheel is its plus and nothing else. The plus opens a sheet ([data-add-sheet]) that goes from the ways in,
 *   to reading, to the recipe, to the wheel. The ways are one color, with painted icons ([data-add-icon]).
 *  First visit (/welcome): pick your fig, with every setting Edit profile has; then what to do first; then a little about you
 *   for someone who plans. Nobody is asked to follow anyone.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery, weekTab } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const box = async (l: Locator) => (await l.boundingBox())!;
const css = (l: Locator, p: string) => l.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), p);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const FIG = "rgb(93, 59, 102)";

for (const width of [390, 320]) {
  test(`R20-1 the percent sits between "All favorites" and "All new", which make way for it (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await pinClock(page);
    await page.goto(`/plan/import?${DS}`);
    const slider = page.locator("[data-new-share]");
    await expect(page.getByText("Only favorites")).toHaveCount(0);
    const range = slider.getByRole("slider");
    // The page is listening once it can copy.
    await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
    const [left, right, percent] = [slider.getByText("All favorites", { exact: true }), slider.getByText("All new", { exact: true }), slider.getByText(/^\d+% new$/)];
    for (const l of [left, percent, right]) {
      expect(await css(l, "transition-property"), "it fades, not blinks").toMatch(/opacity|all/);
      expect(Math.max(...(await css(l, "transition-duration")).split(",").map(parseFloat))).toBeGreaterThan(0.08);
    }
    for (let value = 0; value <= 100; value += 10) {
      await range.fill(String(value));
      await expect(slider).toHaveAttribute("data-new-share", String(value));
      await page.waitForTimeout(350);
      const shown = [];
      for (const l of [left, percent, right]) if (Number(await css(l, "opacity")) > 0.01) shown.push(l);
      // The words themselves, not the box they're centred in.
      const edges = await Promise.all(shown.map((l) => l.evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        const b = r.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top };
      })));
      for (let i = 1; i < edges.length; i++) expect(edges[i].left - edges[i - 1].right, `${value}%: room between words`).toBeGreaterThanOrEqual(6);
      expect(new Set(edges.map((e) => Math.round(e.top))).size, "all in one line").toBe(1);
      expect(edges[0].top, "under the line").toBeGreaterThan((await box(slider.locator("[data-track]"))).y + 30);
      if (value === 0) expect(shown).toEqual([left, right]);
      if (value === 10) expect(shown).toEqual([percent, right]);
      if (value === 50) expect(shown).toEqual([left, percent, right]);
      if (value === 90) expect(shown).toEqual([left, percent]);
      if (value === 100) expect(shown).toEqual([left, right]);
    }
  });
}

test("R20-4 with no week ever, only the reminder: Let’s plan your first week", async ({ page }) => {
  sql("delete from plan_weeks");
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const ask = page.locator("[data-plan-reminder]");
  await expect(ask).toContainText("Let’s plan your first week");
  expect((await ask.innerText()).match(/Let’s/g)).toHaveLength(1);
  await expect(page.getByText(/No week yet|Your meals show up here/)).toHaveCount(0);
  await ask.click();
  await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
});

async function history(page: Page) {
  sql("update plan_meals set status = 'done', rating = null, acted_at = now() where plan_key = 'mon-dinner'");
  sql("update plan_meals set status = 'skipped', acted_at = now() where plan_key in ('mon-lunch', 'fri-dinner')");
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
  return weekTab(page, "History");
}

test("R20-5 Skipped is a quiet label", async ({ page }) => {
  const list = await history(page);
  const label = list.locator('[data-history="skipped"]').first().getByText("Skipped", { exact: true });
  await expect(label).toBeVisible();
  expect(await css(label, "background-color")).toBe("rgba(0, 0, 0, 0)");
  expect(await css(label, "color")).toBe(await css(list.locator('[data-history="skipped"]').first().getByText(/^(Monday lunch|Friday dinner)$/), "color"));
});

for (const width of [390, 320]) {
  test(`R20-6 what to do with a meal is a row of buttons with icons, the main one purple (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const list = await history(page);
    const skipped = list.locator('[data-history="skipped"]').first();
    const today = skipped.getByRole("button", { name: "Make today" });
    expect(await css(today, "background-color")).toBe(FIG);
    expect(await css(today, "color")).toBe("rgb(255, 255, 255)");
    const made = list.locator('[data-history="made"]').first();
    const rate = made.getByRole("button", { name: /^Rate:/ });
    expect(await css(rate, "background-color")).toBe(FIG);
    await expect(made.locator("[data-history-actions] button")).toHaveCount(3);
    for (const card of await list.locator("[data-history]").all()) {
      const c = await box(card);
      const row = card.locator("[data-history-actions]");
      expect((await box(row)).width, "the row is as wide as the card's inside").toBeGreaterThan(c.width - 40);
      const icons = await row.locator("button svg").evaluateAll((all) => all.map((i) => i.innerHTML));
      expect(new Set(icons).size, "a different icon for each").toBe(icons.length);
      for (const b of await row.getByRole("button").all()) {
        await expect(b.locator("svg")).toBeVisible();
        expect((await box(b)).height).toBeGreaterThanOrEqual(44);
        expect(await css(b, "background-color"), "looks like a button").not.toBe("rgba(0, 0, 0, 0)");
        expect(await b.evaluate((el) => el.scrollWidth - el.clientWidth), "its words fit").toBeLessThanOrEqual(0);
      }
    }
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}

test("R20-7 an empty wheel is only its plus, and says what it's for", async ({ page }) => {
  sql("delete from plan_weeks");
  sql("delete from recipes");
  await pinClock(page);
  await page.goto(`/?view=recipes&${DS}`);
  const wheel = page.getByRole("listbox");
  await expect(wheel.getByRole("option")).toHaveCount(1);
  await expect(wheel.locator("[data-plate]")).toHaveCount(0);
  await expect(page.getByText(/^Add your first (breakfast|lunch|dinner|snack)$/)).toBeVisible();
});

test("R20-8 a groceries list has room above its title and below it", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/groceries?list=week&${DS}`);
  const title = await box(page.getByRole("textbox", { name: "List name" }));
  const first = await box(page.getByRole("checkbox").first());
  expect(title.y).toBeGreaterThanOrEqual(30);
  expect(first.y - (title.y + title.height)).toBeGreaterThanOrEqual(14);
});

async function addSheet(page: Page) {
  await pinClock(page);
  await page.goto(`/?view=recipes&${DS}`);
  const wheel = page.getByRole("listbox");
  await expect(wheel).toBeVisible();
  // Turn back to the plus, however many recipes there are.
  for (let i = 0; i < 12 && (await page.getByRole("option", { selected: true }).getAttribute("id")) !== "wheel-add"; i++) {
    await wheel.press("ArrowLeft");
    await page.waitForTimeout(400);
  }
  // A tap on a turning wheel only stops it, so wait until the plus is still.
  const plus = page.getByRole("link", { name: "Add recipe" });
  await expect(async () => {
    const x = (await box(plus)).x;
    await page.waitForTimeout(150);
    expect((await box(plus)).x).toBe(x);
  }).toPass();
  await plus.click();
  const sheet = page.locator("[data-add-sheet]");
  await expect(sheet.getByRole("heading", { name: "Add a recipe" })).toBeVisible();
  return sheet;
}
const RECIPE = { title: "Squash soup", imageUrl: null, sourceUrl: "https://example.com/soup", sourceName: "Example", servings: 1, prepMinutes: 5, cookMinutes: 20, tags: [], ingredientLines: ["300 g butternut squash", "1 tbsp pumpkin seeds"], stepLines: ["Roast it.", "Blend it."], nutrition: null };

test("R20-9 the ways to add a recipe are one color, with painted icons", async ({ page }) => {
  const sheet = await addSheet(page);
  const ways = sheet.locator("[data-add-way]");
  await expect(ways).toHaveText(["Paste a link", "Scan a screenshot", "Paste text"]);
  const colors = new Set<string>();
  for (const w of await ways.all()) {
    colors.add(await css(w, "background-color"));
    await expect(w.locator("svg[data-add-icon]")).toBeVisible();
    await expect(w.locator("svg.lucide")).toHaveCount(0);
  }
  expect(colors.size).toBe(1);
});

test("R20-15 adding a recipe stays in one sheet, from a link to the wheel", async ({ page }) => {
  let answer: () => void = () => {};
  await page.route("**/api/import", async (route) => {
    await new Promise<void>((done) => (answer = done));
    await route.fulfill({ json: { recipe: RECIPE } });
  });
  const sheet = await addSheet(page);
  await sheet.getByRole("button", { name: "Paste a link" }).click();
  await sheet.getByRole("textbox", { name: "Recipe link" }).fill("https://example.com/soup");
  await sheet.getByRole("button", { name: "Read it" }).click();
  await expect(sheet.getByText("Reading your recipe")).toBeVisible();
  answer();
  await expect(sheet.getByRole("textbox", { name: "Recipe name" })).toHaveValue("Squash soup");
  await expect(page).toHaveURL(/view=recipes/);
  const meals = sheet.getByRole("group", { name: "Meals" }).getByRole("button");
  await expect(meals).toHaveCount(4);
  for (const m of await meals.all()) await expect(m.locator("svg[data-food-icon]")).toBeVisible();
  expect(new Set(await meals.locator("svg[data-food-icon]").evaluateAll((all) => all.map((i) => i.innerHTML))).size, "each meal has its own").toBe(4);
  // The meal the wheel was on is already picked.
  await expect(sheet.getByRole("group", { name: "Meals" }).locator('[aria-pressed="true"]').first()).toBeVisible();
  await sheet.getByRole("button", { name: "Put it on my wheel" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/view=recipes/);
  await expect(page.getByRole("option", { selected: true })).toHaveAccessibleName(/Squash soup/);
});

test("R20-15b cancelling the reading goes back to the link, and a link that can't be read says so", async ({ page }) => {
  let hold = true;
  await page.route("**/api/import", async (route) => {
    if (hold) return new Promise(() => {});
    return route.fulfill({ status: 422, json: { error: "Couldn’t find a recipe there." } });
  });
  const sheet = await addSheet(page);
  await sheet.getByRole("button", { name: "Paste a link" }).click();
  await sheet.getByRole("textbox", { name: "Recipe link" }).fill("https://example.com/soup");
  await sheet.getByRole("button", { name: "Read it" }).click();
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet.getByRole("heading", { name: "Paste a link" })).toBeVisible();
  hold = false;
  await sheet.getByRole("button", { name: "Read it" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Couldn’t find a recipe there.");
  await expect(sheet.getByRole("textbox", { name: "Recipe link" })).toHaveValue("https://example.com/soup");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
});

test("R20-15c typing one in, on a small phone: everything is reachable and nothing runs off the side", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const sheet = await addSheet(page);
  // By hand comes first (Ellie, Jan 1: "that's probably the most common"), and every way in shows without scrolling.
  const last = await box(sheet.locator("[data-add-way]").last());
  expect(last.y + last.height).toBeLessThanOrEqual(568);
  expect((await box(sheet.getByRole("textbox", { name: "Recipe name" }))).y).toBeLessThan((await box(sheet.locator("[data-add-way]").first())).y);
  await sheet.getByRole("button", { name: "Next" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Give it a name first");
  await expect(sheet.getByRole("textbox", { name: "Recipe name" })).toBeFocused();
  await sheet.getByRole("textbox", { name: "Recipe name" }).fill("Toast");
  await sheet.getByRole("button", { name: "Next" }).click();
  await expect(sheet.getByRole("group", { name: "Meals" })).toBeVisible();
  await expect(sheet.getByRole("textbox", { name: "Recipe name" })).toHaveValue("Toast");
  const put = sheet.getByRole("button", { name: "Put it on my wheel" });
  await put.scrollIntoViewIfNeeded();
  const b = await box(put);
  expect(b.y + b.height).toBeLessThanOrEqual(568);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  expect((await box(sheet)).y, "the page still shows above it").toBeGreaterThanOrEqual(12);
  await put.click();
  await expect(page.getByRole("option", { selected: true })).toHaveAccessibleName(/Toast/);
});

test("R20-15d a name typed first isn't lost: closing asks, and a recipe read in keeps it", async ({ page }) => {
  await page.route("**/api/import", (route) => route.fulfill({ json: { recipe: RECIPE } }));
  const sheet = await addSheet(page);
  await sheet.getByRole("textbox", { name: "Recipe name" }).fill("My own soup");
  page.once("dialog", (d) => void d.dismiss());
  await page.keyboard.press("Escape");
  await expect(sheet.getByRole("textbox", { name: "Recipe name" })).toHaveValue("My own soup");
  await sheet.getByRole("button", { name: "Paste text" }).click();
  await sheet.getByRole("textbox", { name: "Recipe text" }).fill("300 g squash. Roast it.");
  await sheet.getByRole("button", { name: "Read it" }).click();
  await expect(sheet.getByRole("textbox", { name: "Add ingredient" })).toBeVisible();
  await expect(sheet.getByRole("textbox", { name: "Recipe name" })).toHaveValue("My own soup");
});

for (const [w, h] of [[390, 844], [320, 568]] as const) {
  test(`R20-16 a first visit starts with your fig, and every setting it has (${w}x${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/welcome?${DS}`);
    await expect(page.getByRole("heading", { level: 1, name: /pick your fig/ })).toBeVisible();
    for (const name of ["Skin", "Inside", "Background", "Plate", "Page color"]) await expect(page.getByRole("radiogroup", { name })).toBeVisible();
    const picture = page.locator("[data-profile-photo]");
    await page.getByRole("radiogroup", { name: "Plate" }).getByRole("radio").nth(2).click();
    await expect(picture.locator("[data-plate]")).toBeVisible();
    const top = page.locator("[data-page-color]");
    const before = await css(top, "background-color");
    await page.getByRole("radiogroup", { name: "Page color" }).getByRole("radio", { checked: false }).last().click();
    await expect.poll(() => css(top, "background-color")).not.toBe(before);
    // The button is there without scrolling.
    const next = await box(page.getByRole("button", { name: "That’s me" }));
    expect(next.y + next.height).toBeLessThanOrEqual(h);
    await expect(page.locator("[data-tab-bar]")).toHaveCount(0);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}

test("R20-17 then what to do first: no photos, and planning looks like it does on Plan", async ({ page }) => {
  await page.goto(`/welcome?${DS}`);
  await page.getByRole("button", { name: "That’s me" }).click();
  await expect(page.getByRole("heading", { name: "What do you want to do first?" })).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);
  const plan = page.getByRole("button", { name: /Plan my week/ });
  await expect(plan.locator("svg.lucide-calendar-days")).toBeVisible();
  await expect(plan.locator("[data-plate]")).toBeVisible();
  expect(await css(plan, "background-color")).toBe(FIG);
  await expect(page.getByText(/follow/i)).toHaveCount(0);
  await plan.click();
  await expect(page.getByRole("heading", { name: "A little about you" })).toBeVisible();
  await expect(page.getByText(/Only you can see this/)).toBeVisible();
  await page.getByRole("textbox", { name: "Food I avoid" }).fill("Peanuts");
  await expect(page.getByText(/follow/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Plan my first week" }).click();
  await expect(page).toHaveURL(/\/plan\/import/);
  await page.getByRole("button", { name: "About me" }).click();
  await expect(page.getByRole("textbox", { name: "Food I avoid" })).toHaveValue("Peanuts");
});

test("R20-17b saving recipes first opens the wheel with the sheet up, once", async ({ page }) => {
  await page.goto(`/welcome?${DS}`);
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: /Save my recipes/ }).click();
  await expect(page).toHaveURL(/view=recipes/);
  const sheet = page.locator("[data-add-sheet]");
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.waitForTimeout(600);
  await expect(sheet).toHaveCount(0);
});

test("R20-17c Back goes a step back, not out", async ({ page }) => {
  await page.goto(`/welcome?${DS}`);
  await page.getByRole("button", { name: "That’s me" }).click();
  await page.getByRole("button", { name: /Plan my week/ }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "What do you want to do first?" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /pick your fig/ })).toBeVisible();
});
