/**
 * Feedback round 19 (2026-12-30). Contract:
 *  Plan next week: "How many new recipes?" from "Only favorites" to "All new", then "What's happening next week?". Section
 *   titles start where their boxes do, boxes have 16px corners, and Last week lists what was skipped too ([data-missed]).
 *  Plan: the way to next week is a calendar on a plate. An open card's fig sits bottom right, so its switch keeps the full row.
 *   With no plan, or nothing left to make, the words are on the page itself and the purple reminder asks.
 *  History: a card per meal ([data-history=made|skipped|swapped]), the day above its name, its photo on its plate as cropped.
 *  Groceries: a white page, no tint and no sheet, with its title in one place throughout.
 *  Recipes: an empty wheel is still the wheel. The ways to add a recipe look the same wherever they are ([data-add-way]).
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery, weekTab } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const box = async (l: Locator) => (await l.boundingBox())!;
const css = (l: Locator, p: string) => l.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), p);
const RED = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22400%22 height=%22300%22%3E%3Crect width=%22400%22 height=%22300%22 fill=%22red%22/%3E%3C/svg%3E";
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function planPage(page: Page) {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
}
async function nextWeek(page: Page) {
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByText("Includes the format Claude should reply in.")).toBeVisible();
}
/** Some made, one skipped, one swapped out, and one with a cropped photo on a plate of its own. */
function lived() {
  sql("update plan_meals set status = 'done', rating = 4, acted_at = now() where plan_key = 'mon-dinner'");
  sql("update plan_meals set status = 'skipped', acted_at = now() where plan_key in ('mon-lunch', 'fri-dinner')");
  sql(`update recipes set image_url = '${RED}', plate = 'cherries', photo_focus_x = 20, photo_focus_y = 80, photo_zoom = 2 where id = (select recipe_id from plan_meals where plan_key = 'mon-dinner')`);
}
const title = (key: string) => sql(`select title from plan_meals where plan_key = '${key}'`);

test("R19-1 the slider asks how many new recipes, from only favorites to all new", async ({ page }) => {
  await nextWeek(page);
  await expect(page.getByRole("heading", { name: "How many new recipes?" })).toBeVisible();
  await expect(page.getByText("Try something new?")).toHaveCount(0);
  const slider = page.locator("[data-new-share]");
  await expect(slider.getByText("Only favorites", { exact: true })).toBeAttached();
  await expect(slider.getByText("All new", { exact: true })).toBeAttached();
});

test("R19-2 the week ahead asks what's happening", async ({ page }) => {
  await nextWeek(page);
  await expect(page.getByRole("heading", { name: "What’s happening next week?" })).toBeVisible();
  await expect(page.getByText("Anything coming up?")).toHaveCount(0);
});

for (const width of [390, 320]) {
  test(`R19-3 an open card's fig sits bottom right and the switch keeps the whole row (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await planPage(page);
    const card = page.locator("article").first();
    const tabs = card.getByRole("tablist", { name: "Meal details" });
    const before = await box(tabs);
    await card.locator("[data-meal-toggle]").click();
    const fig = card.getByRole("link", { name: "Start cooking" });
    await expect(fig).toBeVisible();
    await page.waitForTimeout(700);
    const [c, t, f, less] = [await box(card), await box(tabs), await box(fig), await box(card.getByText("Show less", { exact: true }))];
    expect(Math.abs(t.width - before.width), "the switch keeps its width").toBeLessThanOrEqual(1);
    expect(t.width).toBeGreaterThan(c.width - 44);
    expect(f.y, "below the ingredients").toBeGreaterThan(t.y + t.height + 40);
    expect(c.x + c.width - (f.x + f.width), "in the right corner").toBeLessThanOrEqual(20);
    expect(c.y + c.height - (f.y + f.height), "in the bottom corner").toBeLessThanOrEqual(20);
    expect(f.y + f.height).toBeLessThanOrEqual(c.y + c.height);
    expect(Math.min(f.width, f.height)).toBeGreaterThanOrEqual(44);
    expect(Math.abs(less.x + less.width / 2 - (c.x + c.width / 2)), "Show less stays in the middle").toBeLessThanOrEqual(2);
    await fig.click();
    await expect(page).toHaveURL(/\/cook/);
  });
}

test("R19-5 Last week shows what was skipped, below what was made", async ({ page }) => {
  lived();
  await nextWeek(page);
  const last = page.getByRole("region", { name: "Last week" });
  const missed = last.locator("[data-missed]");
  await expect(missed).toHaveCount(2);
  await expect(missed.first()).toContainText(title("mon-lunch"));
  await expect(missed.first()).toContainText("Skipped");
  await expect(missed.first().locator("[data-plate]")).toBeVisible();
  const made = await box(last.getByText(title("mon-dinner")).first());
  expect((await box(missed.first())).y).toBeGreaterThan(made.y);
});

test("R19-5b skipped meals show even when nothing was made", async ({ page }) => {
  sql("update plan_meals set status = 'skipped', acted_at = now() where plan_key = 'mon-lunch'");
  await nextWeek(page);
  const last = page.getByRole("region", { name: "Last week" });
  await expect(last).toContainText("No meals marked made yet.");
  await expect(last.locator("[data-missed]")).toHaveCount(1);
});

for (const width of [390, 320]) {
  test(`R19-8 every title on Plan next week starts where its box does (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    lived();
    await nextWeek(page);
    const edge = (await box(page.getByRole("heading", { level: 1 }))).x;
    const heads = page.getByRole("heading", { level: 2 });
    const named = ["Last week", "How many new recipes?", "What’s happening next week?", "Other factors", "Additional media"];
    for (const name of named) expect((await box(heads.filter({ hasText: name }))).x, name).toBeCloseTo(edge, 0);
    expect((await box(page.getByText(/^Swipe left to leave out/))).x).toBeCloseTo(edge, 0);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}

test("R19-9 the boxes on Plan next week have 16px corners", async ({ page }) => {
  lived();
  await nextWeek(page);
  const boxes = [
    page.locator("[data-about]"),
    page.locator("[data-new-share]"),
    page.getByRole("textbox", { name: "How last week went" }),
    page.getByRole("textbox", { name: "Additional notes" }),
    page.getByRole("group", { name: "The week ahead" }).locator(".."),
    page.getByRole("region", { name: "Last week" }).locator(".bg-white").first(),
    page.getByRole("region", { name: "Other factors" }).locator(".bg-white").first(),
    page.getByRole("region", { name: "Additional media" }).locator(".bg-white").first(),
  ];
  for (const b of boxes) expect(await css(b, "border-top-left-radius")).toBe("16px");
});

test("R19-11 History: the day above the name, and the photo on its plate the way it was cropped", async ({ page }) => {
  lived();
  await planPage(page);
  const list = await weekTab(page, "History");
  const made = list.locator('[data-history="made"]').first();
  const name = made.getByText(title("mon-dinner"), { exact: true });
  const day = made.getByText("Monday dinner", { exact: true });
  await expect(name).toBeVisible();
  expect((await box(day)).y + (await box(day)).height).toBeLessThanOrEqual((await box(name)).y + 2);
  await expect(made.locator('[data-plate="cherries"]')).toBeVisible();
  const img = made.locator("img");
  await expect(img).toBeVisible();
  // The same crop as the recipe was given: over to 20% and down to 80%.
  expect(await css(img, "object-position")).toBe("20% 80%");
  expect(await css(img, "transform")).not.toBe("none");
  await expect(made.getByRole("img", { name: "4 out of 5 stars" })).toBeVisible();
});

test("R19-12 History's cards are the meal's color, and say nothing about calories or steps", async ({ page }) => {
  lived();
  await planPage(page);
  const list = await weekTab(page, "History");
  const made = list.locator('[data-history="made"]').first();
  expect(await css(made, "background-color")).toBe("rgb(232, 216, 238)");
  await expect(list.getByText(/kcal|Ingredients|Steps/)).toHaveCount(0);
});

test("R19-13 a skipped meal looks different from a made one, and says so", async ({ page }) => {
  lived();
  await planPage(page);
  const list = await weekTab(page, "History");
  const skipped = list.locator('[data-history="skipped"]');
  await expect(skipped).toHaveCount(2);
  const badge = skipped.first().getByText("Skipped", { exact: true });
  await expect(badge).toBeVisible();
  expect(await css(badge, "background-color"), "a filled label").not.toBe("rgba(0, 0, 0, 0)");
  expect(await css(skipped.first(), "background-color")).not.toBe(await css(list.locator('[data-history="made"]').first(), "background-color"));
});

test("R19-14 a long name in History fits a small phone, and its photo still opens the recipe", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  lived();
  sql("update plan_meals set title = 'Supercalifragilisticexpialidocious chicken with crispy potatoes, charred broccolini and salsa verde' where plan_key in ('mon-dinner', 'mon-lunch')");
  await planPage(page);
  const list = await weekTab(page, "History");
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  for (const row of await list.locator("[data-history]").all()) expect(await row.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  // On the photo, clear of the buttons in the card.
  await list.locator('[data-history="made"]').first().click({ position: { x: 40, y: 40 } });
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("R19-17 a groceries list is on the plain white page, lined up with the lists page", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/groceries?${DS}`);
  const at = (await box(page.getByRole("heading", { level: 1 }))).x;
  await page.goto(`/groceries?list=week&${DS}`);
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  await expect(page.locator("[data-ground]")).toHaveCount(0);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(255, 255, 255)");
  // A list's own name can be typed over, so it's a field.
  const h1 = await box(page.getByRole("textbox", { name: "List name" }));
  expect(h1.x).toBeCloseTo(at, 0);
  expect(h1.x, "room at the sides").toBeGreaterThanOrEqual(24);
  const clear = await box(page.getByRole("button", { name: "Clear" }));
  expect(390 - (clear.x + clear.width)).toBeGreaterThanOrEqual(16);
  expect(await sideways(page)).toBeLessThanOrEqual(0);
});

test("R19-18 the way to next week is a calendar, not a plus", async ({ page }) => {
  await planPage(page);
  const link = page.getByRole("link", { name: "Plan next week" });
  await expect(link.locator("svg.lucide-calendar-days, svg.lucide-calendar")).toBeVisible();
  await expect(link.locator("svg.lucide-plus")).toHaveCount(0);
});

test("R19-20 no week yet: words on the page, and the purple reminder to plan one", async ({ page }) => {
  sql("delete from plan_weeks");
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const words = page.getByRole("heading", { name: "No week yet" });
  await expect(words).toBeVisible();
  for (const prop of ["border-top-width", "box-shadow"]) expect(await css(words.locator(".."), prop)).toMatch(/^(0px|none)$/);
  const ask = page.locator("[data-plan-reminder]");
  await expect(ask).toBeVisible();
  await expect(ask.locator("svg.lucide-calendar-days, svg.lucide-calendar")).toBeVisible();
  await expect(page.getByRole("link", { name: /Plan next week|Plan your/ })).toHaveCount(1);
  await ask.click();
  await expect(page.getByRole("heading", { level: 1, name: "Plan next week" })).toBeVisible();
});

test("R19-21 all caught up: words on the page, and the same reminder", async ({ page }) => {
  sql("update plan_meals set status = 'done' where status = 'queued'");
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const words = page.getByRole("heading", { name: "All caught up" });
  await expect(words).toBeVisible();
  for (const prop of ["border-top-width", "box-shadow"]) expect(await css(words.locator(".."), prop)).toMatch(/^(0px|none)$/);
  await expect(page.locator("[data-plan-reminder]")).toBeVisible();
  await expect(page.getByRole("link", { name: /Plan next week/ })).toHaveCount(1);
});

test("R19-23 with no recipes the wheel is still there, resting on its plus", async ({ page }) => {
  sql("delete from plan_weeks");
  sql("delete from recipes");
  await pinClock(page);
  await page.goto(`/?view=recipes&${DS}`);
  const wheel = page.getByRole("listbox");
  await expect(wheel).toBeVisible();
  await expect(page.getByRole("option", { selected: true })).toHaveAttribute("id", "wheel-add");
  await expect(page.getByText(/Nothing for|Tag a recipe/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Spin" })).toHaveCount(0);
  await expect(wheel.locator("[data-plate]").first()).toBeVisible();
  await wheel.press("ArrowRight");
  await expect(page.getByRole("option", { selected: true })).toHaveAttribute("id", "wheel-add");
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Add recipe" }).click();
  await expect(page).toHaveURL(/\/recipes\/new/);
});

test("R19-25 the ways to add a recipe look the same in the sheet and on their own page", async ({ page }) => {
  await page.goto(`/recipes/new?${DS}`);
  await page.getByRole("button", { name: "Import recipe" }).click();
  const ways = page.getByRole("dialog").locator("[data-add-way]");
  await expect(ways).toHaveText(["Scan a photo", "Paste a link", "Paste text"]);
  const looks = async (l: Locator) => `${await css(l, "background-color")} ${await css(l, "border-top-left-radius")}`;
  const sheet = new Map<string, string>();
  for (const w of await ways.all()) sheet.set((await w.innerText()).trim(), await looks(w));
  expect([...sheet.values()].some((v) => v.includes("245, 245, 247") || v.includes("242, 242, 247")), "no more gray").toBe(false);
  expect(new Set(sheet.values()).size, "each has its own color").toBe(3);
  await page.goto(`/recipes/import?${DS}`);
  const here = page.locator("[data-add-way]");
  // The page is streamed in hidden first, so wait until they show.
  await expect(here.first()).toBeVisible();
  await expect(here).toHaveCount(2);
  for (const w of await here.all()) {
    expect(await looks(w)).toBe(sheet.get((await w.innerText()).trim()));
    expect((await box(w)).height).toBeGreaterThanOrEqual(44);
  }
});

test("R19-27 Edit profile says that goals are only for you", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await expect(page.getByRole("region", { name: "About me" })).toContainText("Only you can see this");
});
