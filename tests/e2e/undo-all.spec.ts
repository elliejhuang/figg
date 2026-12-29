/**
 * Dec 28, overnight. "Undo brings back everything you removed, not just the last thing."
 * Things removed one after another, while the message is still up, share one Undo.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const id = () => sql("select id from recipes where title like 'Lemon herb%'");
const method = () => sql(`select replace(method, chr(10), '|') from recipes where id = ${id()}`);
const rows = () => sql(`select string_agg(raw || case when selected then '' else ' (off)' end, ';' order by position, id) from ingredients where recipe_id = ${id()}`);
const step = (d: Locator) => d.getByRole("textbox", { name: "Step", exact: true });

async function sheet(page: Page) {
  sql(`update recipes set meal_periods = '{}' where id <> ${id()}`);
  await pinClock(page);
  await page.goto(`/?view=recipes&${DS}`);
  const picked = page.locator('[role="option"][aria-selected="true"]');
  await picked.waitFor();
  if (!(await picked.getAttribute("aria-label"))?.includes("Lemon")) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(700);
  await picked.click();
  const d = page.getByRole("dialog");
  await expect(d.getByRole("textbox", { name: "Ingredient" }).first()).toBeVisible();
  await page.waitForTimeout(600);
  return d;
}
const clear = async (l: Locator) => {
  await l.fill("");
  await l.blur();
};
async function swipe(page: Page, el: Locator, dx: number) {
  const b = (await el.boundingBox())!;
  const [x, y] = [b.x + b.width - 40, b.y + b.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
}

test("two ingredients removed, one Undo: both back, in their places", async ({ page }) => {
  const d = await sheet(page);
  const before = rows();
  const names = d.getByRole("textbox", { name: "Ingredient" });
  const count = await names.count();
  await clear(names.nth(1));
  await expect(names).toHaveCount(count - 1);
  await clear(names.nth(1));
  await expect(names).toHaveCount(count - 2);
  await expect(d.getByRole("status")).toContainText("Removed 2 ingredients");
  await d.getByRole("button", { name: "Undo" }).click();
  await expect(names).toHaveCount(count);
  await expect.poll(rows).toBe(before);
  await expect(d.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("steps removed one after another all come back where they were, keeping what was rewritten since", async ({ page }) => {
  const d = await sheet(page);
  await d.getByRole("tab", { name: "Steps" }).click();
  await expect(step(d)).toHaveCount(4);
  const before = method().split("|");
  await clear(step(d).nth(2));
  await expect(step(d)).toHaveCount(3);
  await clear(step(d).nth(1));
  await expect(step(d)).toHaveCount(2);
  await step(d).nth(0).fill("Heat the oven to 230C.");
  await step(d).nth(0).blur();
  await expect.poll(method).toMatch(/^Heat the oven to 230C\./);
  await expect(d.getByRole("status")).toContainText("Removed 2 steps");
  await d.getByRole("button", { name: "Undo" }).click();
  await expect.poll(method).toBe(["Heat the oven to 230C.", ...before.slice(1)].join("|"));
  await expect(step(d)).toHaveCount(4);
});

test("an ingredient and a step removed together both come back", async ({ page }) => {
  const d = await sheet(page);
  const [r, m] = [rows(), method()];
  await clear(d.getByRole("textbox", { name: "Ingredient" }).nth(1));
  await d.getByRole("tab", { name: "Steps" }).click();
  await clear(step(d).nth(1));
  await expect(d.getByRole("status")).toContainText("Removed 2 things");
  await d.getByRole("button", { name: "Undo" }).click();
  await expect.poll(rows).toBe(r);
  await expect.poll(method).toBe(m);
});

test("both halves of a choice removed: Undo brings back both, with the same one chosen", async ({ page }) => {
  sql(`update ingredients set slot = 'bird' where recipe_id = ${id()} and position = 0`);
  sql(`insert into ingredients (recipe_id, position, raw, name, slot, selected) select ${id()}, 1, '600 g butternut squash', 'butternut squash', 'bird', false`);
  sql(`insert into ingredients (recipe_id, position, raw, name, slot, selected) select ${id()}, 1, '500 g firm tofu', 'firm tofu', 'bird', false`);
  const d = await sheet(page);
  const before = rows();
  await d.getByRole("button", { name: /chicken/ }).first().click();
  await d.getByRole("button", { name: "Edit swaps" }).click();
  const drop = d.getByRole("list", { name: "Edit options" }).getByRole("button", { name: /^Remove/ });
  await drop.first().click();
  await expect.poll(() => rows().split(";").length).toBe(before.split(";").length - 1);
  await drop.first().click();
  await expect.poll(() => rows().split(";").length).toBe(before.split(";").length - 2);
  await d.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => rows().split(";").sort().join(";")).toBe(before.split(";").sort().join(";"));
});

test("groceries: three swiped away, one Undo, ticks and all", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/groceries?list=week&${DS}`);
  const boxes = page.getByRole("checkbox");
  await expect(boxes.first()).toBeVisible();
  await boxes.first().click();
  const all = () => sql("select string_agg(name || checked::text, ';' order by name) from grocery_items");
  await expect.poll(all).toContain("true");
  const [count, before] = [await boxes.count(), all()];
  for (let i = 1; i <= 3; i++) {
    await swipe(page, page.locator("li").filter({ has: boxes }).first(), -140);
    await expect(boxes).toHaveCount(count - i);
  }
  await expect(page.getByText("Removed 3 items")).toBeVisible();
  await page.locator("[data-undo]").click();
  await expect(boxes).toHaveCount(count);
  await expect.poll(all).toBe(before);
});

test("groceries: one removed, then Clear: Undo brings back all of it", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/groceries?list=week&${DS}`);
  const boxes = page.getByRole("checkbox");
  await expect(boxes.first()).toBeVisible();
  const count = await boxes.count();
  await swipe(page, page.locator("li").filter({ has: boxes }).first(), -140);
  await expect(boxes).toHaveCount(count - 1);
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(boxes).toHaveCount(0);
  await page.locator("[data-undo]").click();
  await expect(boxes).toHaveCount(count);
  await expect.poll(() => sql("select count(*) from grocery_items")).toBe(String(count));
});

test("once the message has gone, the next removal starts its own Undo", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/groceries?list=week&${DS}`);
  const boxes = page.getByRole("checkbox");
  await expect(boxes.first()).toBeVisible();
  const count = await boxes.count();
  await swipe(page, page.locator("li").filter({ has: boxes }).first(), -140);
  await expect(page.locator("[data-undo]")).toBeVisible();
  await expect(page.locator("[data-undo]")).toHaveCount(0, { timeout: 8000 });
  await swipe(page, page.locator("li").filter({ has: boxes }).first(), -140);
  await expect(page.locator("[data-undo]")).toBeVisible();
  await expect(page.getByText(/^Removed \d/)).toHaveCount(0);
  await page.locator("[data-undo]").click();
  await expect(boxes).toHaveCount(count - 1);
});

test("Plan: two meals skipped in a row, one Undo brings both back in order", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const cards = page.locator("article");
  await expect(cards.first()).toBeVisible();
  const titles = () => cards.evaluateAll((els) => els.map((e) => e.querySelector("[data-meal-title]")?.textContent));
  const before = await titles();
  for (let i = 1; i <= 2; i++) {
    await cards.first().getByRole("button", { name: "Skip" }).press("Enter");
    await expect(cards).toHaveCount(before.length - i);
  }
  await expect(page.getByText("Skipped 2 meals")).toBeVisible();
  await page.locator("[data-toast-undo]").click();
  await expect.poll(titles).toEqual(before);
  await expect.poll(() => sql("select count(*) from plan_meals where status = 'skipped'")).toBe("0");
});

test("clearing one of two steps that say the same thing removes only that one", async ({ page }) => {
  sql(`update recipes set method = 'Chop.' || chr(10) || 'Stir.' || chr(10) || 'Stir.' || chr(10) || 'Eat.' where id = ${id()}`);
  const d = await sheet(page);
  await d.getByRole("tab", { name: "Steps" }).click();
  await expect(step(d)).toHaveCount(4);
  await clear(step(d).nth(1));
  await expect(step(d)).toHaveCount(3);
  await expect.poll(method).toBe("Chop.|Stir.|Eat.");
  await d.getByRole("button", { name: "Undo" }).click();
  await expect.poll(method).toBe("Chop.|Stir.|Stir.|Eat.");
});
