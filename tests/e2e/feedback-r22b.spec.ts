/** Feedback round 22, more of what was checked (2027-01-01): a mute from the skip message, and saves that overlap in the Menu blacklist. */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const title = (key: string) => sql(`select title from plan_meals where plan_key = '${key}'`);
const verdicts = () => sql("select coalesce(string_agg(title || '|' || verdict || '|' || reasons::text || '|' || note || '|' || coalesce(until::text, ''), ';' order by dish_key), '') from dish_verdicts");
const inDays = (page: Page, n: number) => page.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); }, n);
const message = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ });
const SAYS = { love: (t: string) => `Love ${t}`, mute: (t: string) => `Mute ${t} for a while`, delete: (t: string) => `Delete ${t} forever` };
type Say = keyof typeof SAYS;
const say = (at: Locator | Page, name: string, what: Say) => at.getByRole("button", { name: SAYS[what](name), exact: true });
async function lit(at: Locator | Page, name: string, what: Say | null) {
  for (const s of Object.keys(SAYS) as Say[]) await expect(say(at, name, s), `${s} on ${name}`).toHaveAttribute("aria-pressed", String(s === what));
}
/** Closes the blacklist and opens it again. */
async function reopen(page: Page) {
  const row = page.getByRole("button", { name: /^Menu blacklist/ });
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("[data-no-more-list]")).toBeVisible();
}
const three = (page: Page) => message(page).getByRole("group").getByRole("button");
async function plan(page: Page) {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
}
const skip = (page: Page) => page.locator("article").first().getByRole("button", { name: "Skip" }).press("Enter");

test("R22-5 a heart is kept by a mute from the skip message, and Undo gives it back", async ({ page }) => {
  const name = title("mon-breakfast");
  sql(`insert into dish_verdicts (owner_id, dish_key, title, verdict) values (1, 'veggie scramble on rye', '${name}', 'again')`);
  await plan(page);
  const until = await inDays(page, 28);
  await skip(page);
  await three(page).filter({ hasText: "Mute for a while" }).click();
  await expect.poll(verdicts, "what it goes back to").toBe(`${name}|again|[]||${until}`);
  await page.locator("[data-toast-undo]").click();
  await expect.poll(verdicts).toBe(`${name}|again|[]||`);
});

test("R22-4 in the blacklist, an older save that fails doesn't undo a newer tap", async ({ page }) => {
  sql("insert into dish_verdicts (owner_id, dish_key, title, verdict) values (1, 'liver and onion', 'Liver and onions', 'no'), (1, 'old stew', 'Old stew', 'no')");
  await page.goto(`/account?${DS}`);
  await page.getByRole("button", { name: /^Menu blacklist/ }).click();
  const list = page.locator("[data-no-more-list]");
  let posts = 0;
  await page.route("**/account*", async (r) => {
    if (r.request().method() !== "POST" || ++posts > 1) return r.fallback();
    await new Promise((ok) => setTimeout(ok, 800));
    await r.abort();
  });
  await say(list, "Liver and onions", "mute").click();
  await say(list, "Liver and onions", "love").click();
  await expect(list.getByText("Couldn’t save that. Try again.")).toBeVisible();
  await expect.poll(verdicts).toContain("Liver and onions|again|");
  await lit(list, "Liver and onions", "love");
  await reopen(page);
  await expect(page.getByText("Couldn’t save that. Try again.")).toHaveCount(0);
});

test("R22-5 a dish with low stars that's muted from the skip message is back on the menu after, not deleted", async ({ page }) => {
  const name = title("mon-breakfast");
  // The same dish, made before and given 2 stars.
  sql(`update plan_meals set title = '${name}', leftover_of_key = null, status = 'done', rating = 2, acted_at = now() where plan_key = 'tue-lunch'`);
  await plan(page);
  const until = await inDays(page, 28);
  await skip(page);
  await three(page).filter({ hasText: "Mute for a while" }).click();
  await expect.poll(verdicts, "what it goes back to").toBe(`${name}|again|[]||${until}`);
  await page.locator("[data-toast-undo]").click();
  await expect.poll(verdicts).toBe("");
});

test("R22-4 turning a mute off in the blacklist brings its heart back", async ({ page }) => {
  sql("insert into dish_verdicts (owner_id, dish_key, title, verdict, until) values (1, 'liver and onion', 'Liver and onions', 'again', current_date + 20)");
  await page.goto(`/account?${DS}`);
  await page.getByRole("button", { name: /^Menu blacklist/ }).click();
  const list = page.locator("[data-no-more-list]");
  await lit(list, "Liver and onions", "mute");
  await say(list, "Liver and onions", "mute").click();
  await lit(list, "Liver and onions", "love");
  await expect.poll(verdicts).toBe("Liver and onions|again|[]||");
});

/** Plan next week with Last week's meals and the blacklist both showing: one dinner with 5 stars, one lunch with 2. */
async function both(page: Page) {
  sql("update plan_meals set status = 'done', rating = 5, acted_at = now() where plan_key = 'mon-dinner'");
  sql("update plan_meals set status = 'done', rating = 2, acted_at = now() where plan_key = 'tue-lunch'");
  // Stays in the blacklist, so the list isn't empty when it's opened again.
  sql("update plan_meals set status = 'done', rating = 1, acted_at = now() where plan_key = 'mon-breakfast'");
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  const last = page.getByRole("region", { name: "Last week" });
  await expect(last.getByRole("group", { name: /^Plan / }).first()).toBeVisible();
  await page.getByRole("button", { name: "About me", exact: true }).click();
  await page.waitForTimeout(500); // About me has finished opening, so the row isn't moving under the tap
  const row = page.getByRole("button", { name: /^Menu blacklist/ });
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  const list = page.locator("[data-no-more-list]");
  const name = title("tue-lunch");
  await lit(list, name, "delete");
  return { last, list, name };
}

test("R22-4 Last week and the blacklist, open together, always say the same", async ({ page }) => {
  const { last, list, name } = await both(page);
  const until = await inDays(page, 28);
  await say(last, name, "mute").click();
  await lit(last, name, "mute");
  await lit(list, name, "mute");
  await expect.poll(verdicts).toBe(`${name}|again|[]||${until}`);
  // Going by what it says now, so this turns the mute off.
  await say(list, name, "mute").click();
  await lit(list, name, "love");
  await lit(last, name, "love");
  await expect.poll(verdicts).toBe(`${name}|again|[]||`);
  await say(list, name, "delete").click();
  await lit(last, name, "delete");
  await expect.poll(verdicts).toBe("");
});

for (const fails of [false, true]) {
  test(`R22-4 a slow save in the blacklist${fails ? " that fails" : ""} doesn't undo a newer tap in Last week`, async ({ page }) => {
    const { last, list, name } = await both(page);
    let posts = 0;
    await page.route("**/plan/import*", async (r) => {
      if (r.request().method() !== "POST" || ++posts > 1) return r.fallback();
      await new Promise((ok) => setTimeout(ok, 1200));
      await (fails ? r.abort() : r.fallback());
    });
    await say(list, name, "mute").click();
    await say(last, name, "love").click();
    await lit(list, name, "love");
    await expect.poll(verdicts, { timeout: 15_000 }).toBe(`${name}|again|[]||`);
    expect(posts).toBeGreaterThanOrEqual(2);
    await page.waitForTimeout(300);
    await lit(last, name, "love");
    await lit(list, name, "love");
    if (!fails) return;
    await expect(list.getByText("Couldn’t save that. Try again.")).toBeVisible();
    await reopen(page);
    await expect(page.getByText("Couldn’t save that. Try again.")).toHaveCount(0);
  });
}
