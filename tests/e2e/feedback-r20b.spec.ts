/**
 * Feedback round 20, part 2 (2026-12-31). Contract:
 *  Plan: skipping or swapping says only "Skipped" or "Swapped", with "Don't give me this again" under it. That opens a sheet
 *   with the dish's name and "Why?", nothing to swap. Back changes nothing. Done saves it, and Undo takes it back.
 *  Plan next week: every meal of Last week has a switch, "See again" or "No more". It starts where the stars put it (1 or 2 is
 *   "No more"), and the "No more" ones sit at the bottom under "Claude won't plan these again". The copy for Claude says so.
 *  Recipes: "I made this" on any recipe, with or without a plan, then the usual rating, then an Undo.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const box = async (l: Locator) => (await l.boundingBox())!;
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const verdicts = () => sql("select coalesce(string_agg(dish_key || '|' || verdict || '|' || reasons::text || '|' || note, ';' order by dish_key), '') from dish_verdicts");
const title = (key: string) => sql(`select title from plan_meals where plan_key = '${key}'`);

const again = (page: Page) => page.getByRole("button", { name: "Don’t give me this again" });
const message = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ });

async function planPage(page: Page) {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
}
/** The first card is Monday's breakfast. Its Skip and Swap wait behind it, and take a key press there. */
const FIRST = "mon-breakfast";
const press = (page: Page, name: "Skip" | "Swap") => page.locator("article").first().getByRole("button", { name }).press("Enter");
async function skipFirst(page: Page) {
  await press(page, "Skip");
  return title(FIRST);
}

for (const width of [390, 320]) {
  test(`R20-12 skipping says "Skipped" and offers never again (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await planPage(page);
    const name = await skipFirst(page);
    await expect(message(page)).toContainText("Skipped");
    await expect(message(page)).not.toContainText(name);
    await expect(message(page).getByRole("button", { name: "Undo" })).toBeVisible();
    const [bar, button] = [await box(page.locator("[data-toast-undo]")), await box(again(page))];
    expect(button.y, "under the words").toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/skip-${width}.png` });

    await again(page).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name })).toBeVisible();
    await expect(sheet.getByText("Why?", { exact: true })).toBeVisible();
    await expect(sheet.getByText(/instead|swap/i)).toHaveCount(0);
    for (const r of ["Didn’t like it", "Sick of it", "Too much work", "Not filling"]) await expect(sheet.getByRole("button", { name: r })).toBeVisible();
    await page.waitForTimeout(350);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/why-${width}.png` });
  });
}

test("R20-13 Back, for a tap that was a mistake: nothing saved, and Undo is still there", async ({ page }) => {
  await planPage(page);
  const name = await skipFirst(page);
  for (const leave of ["back", "escape"] as const) {
    await again(page).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Sick of it" }).click();
    if (leave === "back") await sheet.getByRole("button", { name: "Back" }).click();
    else await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(message(page)).toContainText("Skipped");
  }
  expect(verdicts()).toBe("");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("article").first()).toContainText(name);
  await expect.poll(() => sql("select count(*) from plan_meals where status = 'skipped'")).toBe("0");
});

test("R20-12 Done saves why, and Undo takes only that back", async ({ page }) => {
  await planPage(page);
  await skipFirst(page);
  await again(page).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Too much work" }).click();
  await sheet.getByRole("button", { name: "Not filling" }).click();
  await sheet.getByRole("textbox").fill("  gone in two bites ");
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(message(page)).toContainText("Claude won’t plan it again");
  await expect(again(page)).toHaveCount(0);
  await expect.poll(verdicts).toContain(`|no|["Too much work", "Not filling"]|gone in two bites`);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(verdicts).toBe("");
  expect(sql("select count(*) from plan_meals where status = 'skipped'"), "still skipped").toBe("1");
});

test("R20-12 no reason is fine too", async ({ page }) => {
  await planPage(page);
  await skipFirst(page);
  await again(page).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect.poll(verdicts).toMatch(/\|no\|\[\]\|$/);
});

test("R20-12 swapping offers the same for the meal that left, and trading days doesn't", async ({ page }) => {
  await planPage(page);
  const name = title(FIRST);
  const swap = async (at: Page, pick: (options: Locator) => Locator) => {
    await press(at, "Swap");
    await pick(at.locator("[data-swap-option]")).getByRole("button").click();
  };
  // The one from Claude's other ideas has no day on it.
  await swap(page, (o) => o.filter({ hasText: /Overnight oats|Lentil soup|Tuna white bean|Turkey taco/ }).first());
  await expect(message(page)).toContainText("Swapped");
  await expect(message(page)).not.toContainText("Swapped for");
  await expect(message(page), "only \"Swapped\", without the dish's name").not.toContainText(name);
  await again(page).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Back" }).click();

  await page.reload();
  await expect(page.locator("article").first()).toBeVisible();
  await swap(page, (o) => o.filter({ hasText: /Tomorrow|day/i }).first());
  await expect(message(page)).toContainText("Swapped with");
  await expect(again(page)).toHaveCount(0);
});

/* ---------------------------------------------------------------- Last week --- */

/** Dinner 5 stars, lunch 2, breakfast unrated, snack skipped. */
function lived() {
  for (const [key, rating] of [["mon-dinner", "5"], ["tue-lunch", "2"], ["mon-breakfast", "null"]]) sql(`update plan_meals set status = 'done', rating = ${rating}, acted_at = now() where plan_key = '${key}'`);
  sql("update plan_meals set status = 'skipped', acted_at = now() where plan_key = 'mon-snack'");
}
async function lastWeek(page: Page) {
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByText("Includes the format Claude should reply in.")).toBeVisible();
  return page.getByRole("region", { name: "Last week" });
}
const side = (last: Locator, name: string, label: string) => last.getByRole("radiogroup", { name: `Plan ${name} again?` }).getByRole("radio", { name: label });
const order = async (last: Locator) => {
  const names = await last.getByRole("radiogroup").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!.replace(/^Plan (.*) again\?$/, "$1")));
  return names;
};

test("R20-14 the switch starts where the stars put it, best first and no more last", async ({ page }) => {
  lived();
  const last = await lastWeek(page);
  const [top, low, plain, skipped] = ["mon-dinner", "tue-lunch", "mon-breakfast", "mon-snack"].map(title);
  expect(await order(last)).toEqual([top, plain, skipped, low]);
  for (const name of [top, plain, skipped]) await expect(side(last, name, "See again")).toBeChecked();
  await expect(side(last, low, "No more")).toBeChecked();
  const heading = await box(last.getByRole("heading", { name: "Claude won’t plan these again" }));
  expect(heading.y).toBeGreaterThan((await box(side(last, skipped, "No more"))).y);
  expect(await last.getByRole("heading", { name: "Claude won’t plan these again" }).evaluate((h) => getComputedStyle(h).paddingLeft), "its words line up with the cards").toBe("0px");
  expect(heading.y).toBeLessThan((await box(side(last, low, "No more"))).y);
  if (process.env.SHOTS) await last.screenshot({ path: `${process.env.SHOTS}/last-week-390.png` });
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await sideways(page)).toBeLessThanOrEqual(0);
  if (process.env.SHOTS) await last.screenshot({ path: `${process.env.SHOTS}/last-week-320.png` });
});

test("R20-14 No more sends a meal to the bottom, keeps it there, and tells Claude", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  lived();
  let last = await lastWeek(page);
  const [top, low] = [title("mon-dinner"), title("tue-lunch")];
  await side(last, top, "No more").click();
  await expect(side(last, top, "No more")).toBeChecked();
  await expect.poll(() => order(last)).toEqual([title("mon-breakfast"), title("mon-snack"), top, low]);
  await side(last, low, "See again").click();
  await expect.poll(async () => (await order(last)).at(-1)).toBe(top);
  await expect.poll(verdicts).toMatch(/again/);

  await page.reload();
  last = await lastWeek(page);
  await expect(side(last, top, "No more")).toBeChecked();
  await expect(side(last, low, "See again")).toBeChecked();
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect(page.getByText("Copied. Paste it into Claude.")).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const line = (start: string) => text.split("\n").find((l) => l.includes(start)) ?? "";
  expect(line("Recipes I don't like")).toContain(top);
  expect(line("Recipes I don't like")).not.toContain(low);
  expect(line("I'd have them again")).toContain(low);
});

test("R20-14 putting it back where its stars had it keeps nothing", async ({ page }) => {
  lived();
  const last = await lastWeek(page);
  const top = title("mon-dinner");
  await side(last, top, "No more").click();
  await expect.poll(verdicts).toContain("|no|");
  await side(last, top, "See again").click();
  await expect.poll(verdicts).toBe("");
});

test("R20-14 a finger on the switch doesn't slide the card, and the card still opens", async ({ page }) => {
  lived();
  const last = await lastWeek(page);
  const top = title("mon-dinner");
  const at = await box(side(last, top, "No more"));
  await page.mouse.move(at.x + at.width - 10, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x - 120, at.y + at.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(last.getByRole("button", { name: "Remove" }).first()).toBeHidden();
  await last.getByRole("button", { name: `Open ${top}` }).click();
  await expect(page.getByRole("dialog", { name: top })).toBeVisible();
});

test("R20-14 a switch that couldn't be saved goes back and says so", async ({ page }) => {
  lived();
  const last = await lastWeek(page);
  const top = title("mon-dinner");
  await page.route("**/plan/import**", (r) => (r.request().method() === "POST" ? r.abort() : r.fallback()));
  await side(last, top, "No more").click();
  await expect(last.getByText("Couldn’t save that. Try again.")).toBeVisible();
  await expect(side(last, top, "See again")).toBeChecked();
});

test("R20-14 a dish said no to isn't offered as a swap", async ({ page }) => {
  sql("insert into dish_verdicts (owner_id, dish_key, title, verdict) values (1, 'overnight oat with chia', 'Overnight oats with chia', 'no')");
  await planPage(page);
  await press(page, "Swap");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("[data-swap-option]").filter({ hasText: "Overnight oats" })).toHaveCount(0);
});

/* --------------------------------------------------------------- I made this --- */

async function openPancakes(page: Page) {
  await pinClock(page);
  await page.goto(`/?view=recipes&${DS}`);
  await page.getByRole("button", { name: /breakfast|lunch|dinner|snack/ }).first().click();
  await page.getByRole("menuitemradio", { name: "breakfast" }).click();
  await page.getByRole("link", { name: "Open Banana oat pancakes" }).click();
  await expect(page.getByRole("dialog", { name: "Banana oat pancakes" }).getByRole("listitem").first()).toBeVisible();
}

for (const plan of [true, false]) {
  test(`R20-16 I made this, ${plan ? "during a planned week" : "with no plan at all"}`, async ({ page }) => {
    if (!plan) sql("delete from plan_weeks");
    await openPancakes(page);
    if (process.env.SHOTS && plan) await page.screenshot({ path: `${process.env.SHOTS}/i-made-this.png` });
    await page.getByRole("button", { name: "I made this" }).click();
    const rate = page.getByRole("dialog");
    await rate.getByRole("radio", { name: /4/ }).or(rate.getByRole("button", { name: /^4 / })).first().click();
    await rate.getByRole("button", { name: "Done" }).click();
    await expect(message(page)).toContainText("Added to your profile");
    await expect.poll(() => sql("select title || '|' || status || '|' || date || '|' || period || '|' || rating from plan_meals where plan_key like 'made~%'")).toBe("Banana oat pancakes|done|2026-12-16|breakfast|4");
    await page.goto(`/profile?${DS}`);
    await expect(page.getByRole("button", { name: /Banana oat pancakes/ }).first()).toBeVisible();
    if (!plan) {
      await page.goto(`/?${DS}`);
      await expect(page.getByText("Let’s plan your first week"), "a log of meals isn't a plan").toBeVisible();
    }
  });
}

test("R20-16 Undo takes it off again", async ({ page }) => {
  await openPancakes(page);
  const cooks = sql("select count(*) from cooks");
  await page.getByRole("button", { name: "I made this" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Done" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(message(page)).toContainText("Added to your profile");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => sql("select count(*) from plan_meals where plan_key like 'made~%'")).toBe("0");
  expect(sql("select count(*) from cooks")).toBe(cooks);
});
