/**
 * Feedback round 22 (2027-01-01). Contract:
 *  Last week: a heart, a mute and a delete on every meal, made or skipped. Nothing is lit until the stars or a tap say so (1 or 2
 *   stars is deleted). One is lit at a time; tapping it again turns it off. A swipe left has the same three, and there's no swipe to
 *   leave a meal out. Deleted ones go to the bottom, muted ones stay. What was left out before can still be put back.
 *  Mute: 28 days, then it's as if nothing was said. Until then it isn't planned or offered as a swap, and Claude hears it's liked.
 *  Menu blacklist, in About me on Edit profile and Plan next week: folded with its arrow down, arrow up when open. The same cards,
 *   under Muted and Deleted, which stay put when changed.
 *  Skip and swap: one short message with Not now, Mute for a while and Delete forever. No reasons for skipping, anywhere.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const box = async (l: Locator) => (await l.boundingBox())!;
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const shot = async (at: Page | Locator, name: string) => void (process.env.SHOTS && (await at.screenshot({ path: `${process.env.SHOTS}/${name}.png` })));
const title = (key: string) => sql(`select title from plan_meals where plan_key = '${key}'`);
const verdicts = () => sql("select coalesce(string_agg(title || '|' || verdict || '|' || reasons::text || '|' || note || '|' || coalesce(until::text, ''), ';' order by dish_key), '') from dish_verdicts");
/** The clock is pinned, so a mute's last day is too. */
const inDays = (page: Page, n: number) => page.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); }, n);
const words = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const message = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ });

const SAYS = { love: (t: string) => `Love ${t}`, mute: (t: string) => `Mute ${t} for a while`, delete: (t: string) => `Delete ${t} forever` };
type Say = keyof typeof SAYS;
const say = (at: Locator | Page, name: string, what: Say) => at.getByRole("button", { name: SAYS[what](name), exact: true });
async function lit(at: Locator | Page, name: string, what: Say | null) {
  for (const s of Object.keys(SAYS) as Say[]) await expect(say(at, name, s), `${s} on ${name}`).toHaveAttribute("aria-pressed", String(s === what));
}
const order = (at: Locator) => at.getByRole("group", { name: /^Plan .* again\?$/ }).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!.replace(/^Plan (.*) again\?$/, "$1")));

/** Dinner 5 stars, lunch 2, breakfast unrated, snack skipped. */
function lived() {
  for (const [key, rating] of [["mon-dinner", "5"], ["tue-lunch", "2"], ["mon-breakfast", "null"]]) sql(`update plan_meals set status = 'done', rating = ${rating}, acted_at = now() where plan_key = '${key}'`);
  sql("update plan_meals set status = 'skipped', note = 'No time', acted_at = now() where plan_key = 'mon-snack'");
}
async function checkin(page: Page) {
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByText("Includes the format Claude should reply in.")).toBeVisible();
  const last = page.getByRole("region", { name: "Last week" });
  await expect(last.getByRole("group", { name: /^Plan / }).first()).toBeVisible();
  return last;
}
async function copied(page: Page) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect(page.getByText("Copied. Paste it into Claude.")).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  return { text, line: (start: string) => text.split("\n").find((l) => l.startsWith(start)) ?? "" };
}
async function drag(page: Page, card: Locator, dx: number) {
  const b = await box(card);
  const [x, y] = [b.x + b.width / 2, b.y + 20];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(320);
}

/* ---------------------------------------------------------------- Last week --- */

for (const width of [390, 320]) {
  test(`R22-1 every meal has a heart, a mute and a delete, as its stars have it (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    lived();
    const last = await checkin(page);
    const [top, low, plain, skipped] = ["mon-dinner", "tue-lunch", "mon-breakfast", "mon-snack"].map(title);
    expect(await order(last)).toEqual([top, plain, skipped, low]);
    for (const name of [top, plain, skipped]) await lit(last, name, null);
    await lit(last, low, "delete");
    await expect(last.getByRole("radio")).toHaveCount(0);
    for (const name of [top, skipped]) {
      const [a, b, c] = await Promise.all((["love", "mute", "delete"] as const).map((s) => box(say(last, name, s))));
      expect(a.x + a.width).toBeLessThanOrEqual(b.x + 0.5);
      expect(b.x + b.width).toBeLessThanOrEqual(c.x + 0.5);
      for (const at of [a, b, c]) expect(Math.min(at.width, at.height)).toBeGreaterThanOrEqual(44);
      expect(Math.abs(a.y - c.y)).toBeLessThan(1);
    }
    const heading = await box(last.getByRole("heading", { name: "Claude won’t plan these again" }));
    expect(heading.y).toBeGreaterThan((await box(say(last, skipped, "love"))).y);
    expect(heading.y).toBeLessThan((await box(say(last, low, "love"))).y);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await shot(last, `last-${width}`);
  });
}

test("R22-1 a tap lights one, tapping it again turns it off, and it's all kept", async ({ page }) => {
  lived();
  let last = await checkin(page);
  const top = title("mon-dinner");
  const until = await inDays(page, 28);
  await say(last, top, "love").click();
  await lit(last, top, "love");
  await expect.poll(verdicts).toBe(`${top}|again|[]||`);
  await say(last, top, "mute").click();
  await lit(last, top, "mute");
  await expect(last.getByText(`Muted until ${words(until)}`)).toBeVisible();
  await expect.poll(verdicts, "with the heart it goes back to").toBe(`${top}|again|[]||${until}`);
  expect((await order(last))[0], "a muted one stays where it is").toBe(top);
  await say(last, top, "delete").click();
  await expect.poll(verdicts).toBe(`${top}|no|[]||`);
  await expect.poll(async () => (await order(last)).indexOf(top)).toBe(2);
  await page.reload();
  last = await checkin(page);
  await lit(last, top, "delete");
  await say(last, top, "delete").click();
  await lit(last, top, null);
  await expect.poll(verdicts).toBe("");
});

test("R22-1 a dish with low stars comes off when its delete is turned off", async ({ page }) => {
  lived();
  const last = await checkin(page);
  const low = title("tue-lunch");
  await say(last, low, "delete").click();
  await lit(last, low, "love");
  await expect.poll(verdicts).toBe(`${low}|again|[]||`);
  await say(last, low, "delete").click();
  await lit(last, low, "delete");
  await expect.poll(verdicts, "its stars say it already").toBe("");
});

test("R22-1 a tap that couldn't be saved goes back and says so", async ({ page }) => {
  lived();
  const last = await checkin(page);
  const top = title("mon-dinner");
  await page.route("**/plan/import**", (r) => (r.request().method() === "POST" ? r.abort() : r.fallback()));
  await say(last, top, "mute").click();
  await expect(last.getByText("Couldn’t save that. Try again.")).toBeVisible();
  await lit(last, top, null);
});

test("R22-1 a failed save goes back even when another meal was tapped meanwhile", async ({ page }) => {
  lived();
  const last = await checkin(page);
  const [top, plain] = [title("mon-dinner"), title("mon-breakfast")];
  let posts = 0;
  await page.route("**/plan/import**", async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    if (++posts > 1) return r.fallback();
    await new Promise((ok) => setTimeout(ok, 800));
    await r.abort();
  });
  await say(last, top, "mute").click();
  await say(last, plain, "love").click();
  await expect(last.getByText("Couldn’t save that. Try again.")).toBeVisible();
  await lit(last, top, null);
  await lit(last, plain, "love");
  await expect.poll(verdicts).toBe(`${plain}|again|[]||`);
});

test("R22-1 why she deleted it comes back when delete is turned off and on", async ({ page }) => {
  lived();
  const top = title("mon-dinner");
  let last = await checkin(page);
  await say(last, top, "delete").click();
  await expect.poll(verdicts).toBe(`${top}|no|[]||`);
  sql(`update dish_verdicts set reasons = '["Sick of it"]', note = 'too salty'`);
  await page.reload();
  last = await checkin(page);
  await say(last, top, "delete").click();
  await expect.poll(verdicts).toBe("");
  await say(last, top, "delete").click();
  await expect.poll(verdicts).toBe(`${top}|no|["Sick of it"]|too salty|`);
});

test("R22-1 when a mute ends, a heart is back, and low stars don't delete it", async ({ page }) => {
  lived();
  const [top, low, plain] = ["mon-dinner", "tue-lunch", "mon-breakfast"].map(title);
  let last = await checkin(page);
  await say(last, top, "love").click();
  for (const name of [top, low, plain]) await say(last, name, "mute").click();
  await expect.poll(() => sql("select count(*) from dish_verdicts where until is not null")).toBe("3");
  sql("update dish_verdicts set until = current_date - 2");
  await page.reload();
  last = await checkin(page);
  await lit(last, top, "love");
  await lit(last, low, "love");
  await lit(last, plain, null);
});

/* -------------------------------------------------------------------- Swipe --- */

for (const width of [390, 320]) {
  test(`R22-2 a swipe has the same three, and nothing to leave out (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    lived();
    const last = await checkin(page);
    const [top, skipped] = [title("mon-dinner"), title("mon-snack")];
    await expect(last.getByText(/leave out/i)).toHaveCount(0);
    for (const name of [top, skipped]) {
      const card = last.getByRole("article", { name: new RegExp(`: ${name}$`) });
      await drag(page, card, -70);
      await expect(card.locator("xpath=./button")).toHaveText(["Love", "Mute", "Delete"]);
      const tiles = ["Love", "Mute", "Delete"].map((t) => card.getByRole("button", { name: t, exact: true }));
      const at = [];
      for (const t of tiles) {
        await expect(t).toBeVisible();
        at.push(await box(t));
      }
      const whole = await box(card);
      expect(at[0].x + at[0].width).toBeLessThan(at[1].x);
      expect(at[1].x + at[1].width).toBeLessThan(at[2].x);
      expect(at[2].x + at[2].width).toBeCloseTo(whole.x + whole.width, 0);
      const slid = await box(card.locator("[data-card]"));
      expect(slid.x + slid.width, "the card clears them").toBeLessThanOrEqual(at[0].x);
      await expect(card.getByRole("button", { name: "Remove" })).toHaveCount(0);
      if (name === top) await shot(last, `swipe-${width}`);
      // The same pull back closes it.
      const open = await box(card);
      await page.mouse.move(open.x + 12, open.y + 20);
      await page.mouse.down();
      await page.mouse.move(open.x + 82, open.y + 20, { steps: 8 });
      await page.mouse.up();
      await expect(tiles[0]).toBeHidden();
    }
    const card = last.getByRole("article", { name: new RegExp(`: ${top}$`) });
    await drag(page, card, -70);
    await card.getByRole("button", { name: "Mute", exact: true }).click();
    await lit(last, top, "mute");
    for (const [label, what] of [["Love", "love"], ["Delete", "delete"]] as const) {
      await drag(page, card, -70);
      await card.getByRole("button", { name: label, exact: true }).click();
      await lit(last, top, what);
    }
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}

for (const width of [390, 320]) {
  test(`R22-2 swiping to what's already so changes nothing, and a tap on a slid card only closes it (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    lived();
    const last = await checkin(page);
    const [top, low] = [title("mon-dinner"), title("tue-lunch")];
    const cardOf = (name: string) => last.getByRole("article", { name: new RegExp(`: ${name}$`) });
    await drag(page, cardOf(low), -70);
    await cardOf(low).getByRole("button", { name: "Delete", exact: true }).click();
    await page.waitForTimeout(600);
    await lit(last, low, "delete");
    expect(verdicts(), "its stars say it already").toBe("");

    await drag(page, cardOf(top), -70);
    const at = await box(say(last, top, "delete"));
    expect(at.x + at.width / 2, "its own small Delete is still on the screen").toBeGreaterThan(0);
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await expect(cardOf(top).getByRole("button", { name: "Delete", exact: true })).toBeHidden();
    await page.waitForTimeout(300);
    await lit(last, top, null);
    expect(verdicts()).toBe("");
  });
}

test("R22-2 the card still opens, and a swipe can start on the buttons' row", async ({ page }) => {
  lived();
  const last = await checkin(page);
  const top = title("mon-dinner");
  const card = last.getByRole("article", { name: new RegExp(`: ${top}$`) });
  const at = await box(say(last, top, "delete"));
  await page.mouse.move(at.x + 20, at.y + 20);
  await page.mouse.down();
  await page.mouse.move(at.x - 60, at.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect(card.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
  await expect.poll(verdicts, "a swipe isn't a tap").toBe("");
  await card.press("Escape");
  await card.getByRole("button", { name: `Open ${top}` }).click();
  await expect(page.getByRole("dialog", { name: top })).toBeVisible();
});

test("R22-2 a meal left out before can be put back", async ({ page }) => {
  lived();
  const id = sql("select id from plan_meals where plan_key = 'mon-dinner'");
  await page.addInitScript((id) => localStorage.getItem("recipe-box:week-checkin@1") ?? localStorage.setItem("recipe-box:week-checkin@1", JSON.stringify({ leftOut: [id] })), Number(id));
  const last = await checkin(page);
  await expect(last.getByRole("group", { name: `Plan ${title("mon-dinner")} again?` })).toHaveCount(0);
  await last.getByRole("button", { name: "Put back 1" }).click();
  await expect(last.getByRole("group", { name: `Plan ${title("mon-dinner")} again?` })).toBeVisible();
});

/* --------------------------------------------------------- What Claude hears --- */

test("R22-3 Claude hears what's loved, what's muted until when, and what's deleted, each in one place", async ({ page }) => {
  lived();
  const last = await checkin(page);
  const [top, plain, skipped, low] = ["mon-dinner", "mon-breakfast", "mon-snack", "tue-lunch"].map(title);
  const until = await inDays(page, 28);
  await say(last, top, "love").click();
  await say(last, plain, "mute").click();
  await say(last, skipped, "delete").click();
  await expect.poll(verdicts).toContain(skipped);
  const { text, line } = await copied(page);
  expect(line("I'd love these again:")).toContain(top);
  expect(line("Muted for now:")).toBe(`Muted for now: ${plain} (not before ${words(until)})`);
  expect(line("Recipes I don't like:")).toContain(skipped);
  expect(line("Recipes I don't like:")).toContain(low);
  for (const name of [top, plain]) expect(line("Recipes I don't like:")).not.toContain(name);
  expect(text.toLowerCase(), "no reasons for skipping").not.toMatch(/no time|missing something|not feeling it/);
  expect(text).toContain("Skipping or swapping a meal only means not that day");
  expect(text).toMatch(/"Muted for now" are ones I like .*don't plan them before the day beside them/);
  expect(text).toMatch(/"I'd love these again" are favorites/);
});

test("R22-3 a muted dish isn't offered as a swap until its time is up", async ({ page }) => {
  const options = page.locator("[data-swap-option]").filter({ hasText: "Overnight oats" });
  const open = async () => {
    await pinClock(page);
    await page.goto(`/?${DS}`);
    await page.locator("article").first().getByRole("button", { name: "Swap" }).press("Enter");
    await expect(page.locator("[data-swap-option]").first()).toBeVisible();
  };
  const put = (until: string) => sql(`insert into dish_verdicts (owner_id, dish_key, title, verdict, until) values (1, 'overnight oat with chia', 'Overnight oats with chia', 'no', ${until}) on conflict (owner_id, dish_key) do update set until = excluded.until`);
  put("current_date + 3");
  await open();
  await expect(options).toHaveCount(0);
  put("current_date - 1");
  await open();
  await expect(options).not.toHaveCount(0);
});

/* ------------------------------------------------------------ Menu blacklist --- */

/** One deleted with its reasons, one deleted by its stars, one muted, and one whose mute has run out. None is in Last week. */
function off() {
  const first = sql("select owner_id from plan_weeks order by id desc limit 1");
  sql(`insert into plan_weeks (id, owner_id, week_of, raw) values (-1, ${first}, '2026-11-02', '')`);
  sql(`insert into plan_meals (week_id, recipe_id, plan_key, date, period, position, title, servings, status, rating) select -1, recipe_id, 'old-a', '2026-11-03', 'dinner', 0, 'Sardine bake', 1, 'done', 2 from plan_meals limit 1`);
  sql(`insert into dish_verdicts (owner_id, dish_key, title, verdict, reasons, note, until) values
    (${first}, 'liver and onion', 'Liver and onions', 'no', '["Sick of it","Too much work"]', 'never again', null),
    (${first}, 'overnight oat with chia', 'Overnight oats with chia', 'no', '[]', '', current_date + 9),
    (${first}, 'old stew', 'Old stew', 'no', '[]', '', current_date - 1)`);
}

for (const at of ["/account", "/plan/import"]) {
  for (const width of [390, 320]) {
    test(`R22-4 the Menu blacklist is the same cards, muted then deleted (${at}, ${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      off();
      await pinClock(page);
      await page.goto(`${at}?${DS}`);
      if (at !== "/account") await page.getByRole("button", { name: "About me", exact: true }).click();
      const row = page.getByRole("button", { name: /^Menu blacklist/ });
      await expect(row).toHaveText("Menu blacklist 3");
      await expect(row.locator("svg")).toHaveClass(/lucide-chevron-down/);
      const turned = () => row.locator("svg").evaluate((s) => getComputedStyle(s).rotate);
      await expect(row).toHaveAttribute("aria-expanded", "false");
      expect(await turned(), "the arrow points down while it's closed").toBe("none");
      const around = async (name: string) => { if (process.env.SHOTS && width === 390 && at !== "/account") { const b = await box(row); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, clip: { x: 0, y: Math.max(0, b.y - 12), width, height: Math.min(name === "row-open" ? 220 : b.height + 24, 844 - Math.max(0, b.y - 12)) } }); } };
      await page.waitForTimeout(500); // About me has finished opening
      await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await around("row-closed");
      await row.click();
      await expect.poll(turned).toBe("180deg");
      await page.waitForTimeout(350);
      await around("row-open");
      const list = page.locator("[data-no-more-list]");
      const [muted, deleted] = ["Muted", "Deleted"].map((name) => list.getByRole("region", { name }));
      expect(await order(muted)).toEqual(["Overnight oats with chia"]);
      expect((await order(deleted)).sort()).toEqual(["Liver and onions", "Sardine bake"]);
      expect((await box(muted)).y).toBeLessThan((await box(deleted)).y);
      await expect(page.getByText("Old stew")).toHaveCount(0);
      await expect(deleted.getByText("Sick of it · Too much work")).toBeVisible();
      // Nothing said beside the buttons is cut off.
      for (const words of await list.locator("[data-says]").all()) expect(await words.evaluate((e) => Math.max(e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth)), await words.innerText()).toBeLessThanOrEqual(1);
      await expect(muted.locator("[data-says]")).toHaveText(/^Muted until\s[A-Z][a-z]{2}\s\d+$/);
      // A card like Last week's: a plate, and the same three buttons.
      for (const g of await list.getByRole("group", { name: /^Plan / }).all()) await expect(g.getByRole("button")).toHaveCount(3);
      expect((await box(list.locator("[data-card] .size-16").first())).width).toBe(64);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      await page.waitForTimeout(350);
      await shot(list, `list${at.replace(/\//g, "-")}-${width}`);
      // Gray once it's deleted, like there.
      const gray = (at: Locator) => at.locator("[data-card] > span").first().evaluate((e) => getComputedStyle(e).filter);
      expect(await gray(muted)).toBe("none");
      expect(await gray(deleted)).toContain("grayscale");
      // And the same swipe.
      const oats = list.getByRole("group", { name: "Overnight oats with chia", exact: true });
      await oats.evaluate((el) => el.scrollIntoView({ block: "center" })); // the mouse only reaches what's on the screen
      await drag(page, oats, -70);
      for (const t of ["Love", "Mute", "Delete"]) await expect(oats.getByRole("button", { name: t, exact: true })).toBeVisible();
      await oats.press("Escape");

      await say(list, "Liver and onions", "delete").click();
      await lit(list, "Liver and onions", null);
      await expect(list.getByText("Back on the menu")).toBeVisible();
      const back = list.getByText("Back on the menu");
      expect(await back.evaluate((e) => Math.max(e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth)), "not cut off").toBeLessThanOrEqual(1);
      if (width === 320) return;
      await expect.poll(verdicts).not.toContain("Liver");
      await say(list, "Liver and onions", "delete").click();
      await expect.poll(verdicts, "its reasons come back with it").toContain('Liver and onions|no|["Sick of it", "Too much work"]|never again|');
      await say(list, "Overnight oats with chia", "love").click();
      await expect.poll(verdicts).toContain("Overnight oats with chia|again|[]||");
      expect(await order(muted), "still there, in case that was a mistake").toEqual(["Overnight oats with chia"]);
      await row.click();
      await row.click();
      await expect(list.getByText("Overnight oats with chia")).toHaveCount(0);
    });
  }
}

/* --------------------------------------------------------- Skip and swap --- */

const three = (page: Page) => message(page).getByRole("group").getByRole("button");
async function plan(page: Page) {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
}
const skip = (page: Page) => page.locator("article").first().getByRole("button", { name: "Skip" }).press("Enter");

for (const width of [390, 375, 320]) {
  test(`R22-5 the message after a skip is two short rows (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await plan(page);
    await skip(page);
    await expect(message(page)).toContainText("Skipped");
    await expect(three(page)).toHaveText(["Not now", "Mute for a while", "Delete forever"]);
    const at = await three(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    expect(new Set(at.map((b) => Math.round(b.y))).size, "in one row").toBe(1);
    for (const b of at) expect(b.height).toBeGreaterThanOrEqual(44);
    const whole = await box(message(page).locator("> div"));
    expect(whole.height, "it was 161").toBeLessThanOrEqual(112);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await shot(page, `skip-${width}`);
  });
}

test("R22-5 Not now only puts the message away", async ({ page }) => {
  await plan(page);
  await skip(page);
  await three(page).filter({ hasText: "Not now" }).click();
  await expect(message(page)).toHaveCount(0);
  await expect.poll(() => sql("select status || '|' || coalesce(note, '') from plan_meals where plan_key = 'mon-breakfast'")).toBe("skipped|");
  expect(verdicts()).toBe("");
});

test("R22-5 Mute says until when, and can be undone", async ({ page }) => {
  await plan(page);
  const name = title("mon-breakfast");
  const until = await inDays(page, 28);
  await skip(page);
  await three(page).filter({ hasText: "Mute for a while" }).click();
  await expect(message(page)).toContainText(`Muted until ${words(until)}`);
  await expect.poll(verdicts).toBe(`${name}|no|[]||${until}`);
  await page.locator("[data-toast-undo]").click();
  await expect.poll(verdicts).toBe("");
});

test("R22-5 Delete forever asks why, with a way back, and keeps the recipe", async ({ page }) => {
  await plan(page);
  const name = title("mon-breakfast");
  const recipes = sql("select count(*) from recipes");
  await skip(page);
  await three(page).filter({ hasText: "Delete forever" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name })).toBeVisible();
  await sheet.getByRole("button", { name: "Back" }).click();
  await expect(sheet).toBeHidden();
  expect(verdicts()).toBe("");
  await three(page).filter({ hasText: "Delete forever" }).click();
  await sheet.getByRole("button", { name: "Sick of it" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect.poll(verdicts).toBe(`${name}|no|["Sick of it"]||`);
  expect(sql("select count(*) from recipes")).toBe(recipes);
});

test("R22-5 after two skips it says which meal the three are about", async ({ page }) => {
  await plan(page);
  const second = title("mon-lunch");
  await skip(page);
  await expect(message(page)).toContainText("Skipped");
  await skip(page);
  await expect(message(page)).toContainText("Skipped 2 meals");
  await expect(message(page)).toContainText(second);
  await shot(page, "skip-two");
  await three(page).filter({ hasText: "Mute for a while" }).click();
  await expect.poll(verdicts).toContain(`${second}|no|`);
});

test("R22-5 a reason given for a skip before isn't shown anywhere", async ({ page }) => {
  lived();
  const last = await checkin(page);
  await expect(last).not.toContainText("No time");
  await page.goto(`/?${DS}`);
  await page.getByRole("button", { name: "History" }).or(page.getByRole("tab", { name: "History" })).first().click();
  await expect(page.locator("[data-history-actions]").first()).toBeVisible();
  await expect(page.getByText(title("mon-snack")).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("No time")).toHaveCount(0);
});
