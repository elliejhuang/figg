/**
 * Feedback round 21 (2026-12-31, evening). Contract:
 *  No more: a dish can be looked up and taken off the list after its meal has left Last week, from About me on Edit profile and
 *   on Plan next week. The switch stays put, so a wrong tap can be taken back, and what she said before comes back with it.
 *  Leftovers: a card that uses one up says "Uses your spinach". A swapped-in meal doesn't.
 *  Skipping: the message offers a quick reason. It's optional, it can be taken back, History and Last week show it, Claude hears
 *   it, and it never turns into a note on a meal she made after all.
 *  History: the copy for Claude lists every dish she made or skipped, one line each. Claude isn't asked to explain itself.
 *  Last week: one card a dish, however often it came up, and "leftover" meals count as their dish everywhere.
 *  The wheel: "Not now" is remembered, so a dish made again that week isn't asked about again.
 *  About me: its rows are all there from the start, so nothing moves under a tap when last week's meals arrive.
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const title = (key: string) => sql(`select title from plan_meals where plan_key = '${key}'`);
const verdicts = () => sql("select coalesce(string_agg(dish_key || '|' || verdict || '|' || reasons::text || '|' || note, ';' order by dish_key), '') from dish_verdicts");
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const shot = async (page: Page, name: string) => void (process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` })));
const FIRST = "mon-breakfast";
const message = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ });
const why = (page: Page) => page.getByRole("group", { name: "Why?" });
const note = (key = FIRST) => sql(`select coalesce(note, '') || '|' || status from plan_meals where plan_key = '${key}'`);

async function plan(page: Page) {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  await expect(page.locator("article").first()).toBeVisible();
}
const skip = (page: Page) => page.locator("article").first().getByRole("button", { name: "Skip" }).press("Enter");
async function checkin(page: Page) {
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByText("Includes the format Claude should reply in.")).toBeVisible();
}
async function copied(page: Page) {
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect(page.getByText("Copied. Paste it into Claude.")).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

/* ------------------------------------------------------------------ No more --- */

/** One said outright with its reasons, one only by its stars, both in an older week, so Last week has neither. */
function disliked() {
  const first = sql("select owner_id from plan_weeks order by id desc limit 1");
  sql(`insert into plan_weeks (owner_id, week_of, raw) values (${first}, '2026-11-02', '')`);
  sql("update plan_weeks set id = -1 where week_of = '2026-11-02'");
  sql(`insert into plan_meals (week_id, recipe_id, plan_key, date, period, position, title, servings, status, rating) select -1, recipe_id, 'old-a', '2026-11-03', 'dinner', 0, 'Sardine bake', 1, 'done', 2 from plan_meals limit 1`);
  sql(`insert into dish_verdicts (owner_id, dish_key, title, verdict, reasons, note) values (${first}, 'liver and onion', 'Liver and onions', 'no', '["Sick of it"]', 'never again')`);
}
const keyOf = (name: string) => sql(`select dish_key from dish_verdicts where title = '${name}'`);

for (const at of ["/account", "/plan/import"]) {
  test(`R21-1 No more can be taken back later (${at})`, async ({ page }) => {
    disliked();
    await pinClock(page);
    await page.goto(`${at}?${DS}`);
    if (at === "/plan/import") await page.getByRole("button", { name: "About me" }).click();
    const row = page.getByRole("button", { name: /^Don’t plan again/ });
    await expect(row).toContainText("2");
    await row.click();
    const list = page.locator("[data-no-more-list]");
    // About me may still be folding open.
    await expect.poll(async () => {
      const [box, above] = [(await row.boundingBox())!, (await page.getByLabel("Food I avoid").boundingBox())!];
      return box.y - above.y - above.height;
    }, "room under the food box").toBeGreaterThanOrEqual(16);
    await expect(list.getByText("Liver and onions")).toBeVisible();
    await expect(list.getByText("Sick of it · “never again”")).toBeVisible();
    await expect(list.getByText("You gave it 2 stars")).toBeVisible();
    await page.waitForTimeout(350);
    await list.scrollIntoViewIfNeeded();
    await shot(page, `no-more${at.replaceAll("/", "-")}`);

    const say = (dish: string, to: string) => list.getByRole("radiogroup", { name: `Plan ${dish} again?` }).getByRole("radio", { name: to });
    const key = keyOf("Liver and onions");
    await say("Liver and onions", "See again").click();
    await expect.poll(verdicts).toBe("");
    await expect(say("Liver and onions", "See again"), "still there, in case that was a mistake").toBeChecked();
    await say("Liver and onions", "No more").click();
    await expect.poll(verdicts, "with what she said before").toBe(`${key}|no|["Sick of it"]|never again`);

    await say("Sardine bake", "See again").click();
    await expect.poll(verdicts, "its stars would say no, so this is kept").toContain("|again|[]|");
    await say("Sardine bake", "No more").click();
    await expect.poll(verdicts, "and back to its stars").toBe(`${key}|no|["Sick of it"]|never again`);

    await say("Liver and onions", "See again").click();
    await expect.poll(verdicts).toBe("");
    await page.reload();
    if (at === "/plan/import") await page.getByRole("button", { name: "About me" }).click();
    await expect(row).toContainText("1");
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  });
}

test("R21-1 a switch that doesn't save goes back and says so", async ({ page }) => {
  disliked();
  await page.goto(`/account?${DS}`);
  await page.getByRole("button", { name: /^Don’t plan again/ }).click();
  await page.route("**/account*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  const group = page.getByRole("radiogroup", { name: "Plan Liver and onions again?" });
  await group.getByRole("radio", { name: "See again" }).click();
  await expect(page.getByText("Couldn’t save that. Try again.")).toBeVisible();
  await expect(group.getByRole("radio", { name: "No more" })).toBeChecked();
});

test("R21-1 with nothing on the list, it says what goes there", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await page.getByRole("button", { name: /^Don’t plan again/ }).click();
  await expect(page.getByText("Nothing here. Meals you say No more to show up here.")).toBeVisible();
  expect(verdicts()).toBe("");
});

/* ---------------------------------------------------------------- Leftovers --- */

test("R21-2 a card says which leftovers it uses, until it's swapped", async ({ page }) => {
  sql(`update plan_weeks set raw = '{"meals":[{"id":"${FIRST}","uses_up":["spinach","brown rice"]},{"id":"mon-lunch","uses_up":["feta"]},{"id":"mon-dinner","uses_up":"oops"}]}' where id = (select max(id) from plan_weeks)`);
  await plan(page);
  const card = page.locator("article").first();
  await expect(card.locator("[data-meal-uses]")).toHaveText("Uses your spinach and brown rice");
  await expect(page.locator("[data-meal-uses]")).toHaveCount(2);
  await shot(page, "uses");
  // The save is held back, so this is the card itself and not the page's next data.
  let save = () => {};
  const held = new Promise<void>((done) => (save = done));
  await page.route("**/*", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await card.getByRole("button", { name: "Swap" }).press("Enter");
  await page.locator("[data-swap-option]").filter({ hasText: /Overnight oats|Lentil soup|Tuna white bean|Turkey taco/ }).first().getByRole("button").click();
  await expect(message(page)).toContainText("Swapped");
  await page.waitForTimeout(800);
  expect(await page.locator("[data-meal-uses]").allInnerTexts()).toEqual(["Uses your feta"]);
  save();
});

/* ------------------------------------------------------------------ Skipping --- */

for (const width of [390, 320]) {
  test(`R21-3 a quick reason for a skip (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await plan(page);
    await skip(page);
    await expect(why(page).getByRole("button")).toHaveText(["No time", "Not feeling it", "Missing something"]);
    for (const b of await why(page).getByRole("button").all()) {
      const at = (await b.boundingBox())!;
      expect(at.height).toBeGreaterThanOrEqual(44);
      expect(await b.evaluate((el) => el.scrollWidth - el.clientWidth), "the words fit").toBeLessThanOrEqual(0);
    }
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await why(page).getByRole("button", { name: "No time" }).click();
    await expect(why(page).getByRole("button", { name: "No time" })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(note).toBe("No time|skipped");
    await shot(page, `skip-why-${width}`);
    await why(page).getByRole("button", { name: "Not feeling it" }).click();
    await expect.poll(note, "one reason at a time").toBe("Not feeling it|skipped");
    await why(page).getByRole("button", { name: "Not feeling it" }).click();
    await expect.poll(note, "and it can be taken back").toBe("|skipped");
  });
}

test("R21-3 History shows the reason, and making the meal after all forgets it", async ({ page }) => {
  await plan(page);
  const name = title(FIRST);
  await skip(page);
  await why(page).getByRole("button", { name: "Missing something" }).click();
  await expect.poll(note).toBe("Missing something|skipped");
  await page.reload();
  await page.getByRole("tab", { name: "History" }).click();
  const row = page.locator("[data-history=skipped]").filter({ hasText: name });
  await expect(row.locator("[data-skip-why]")).toHaveText("Missing something");
  await expect(row).toContainText("Skipped");
  await row.getByRole("button", { name: "Make today" }).click();
  await expect.poll(note).toBe("|queued");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(note, "undone, it's skipped for the same reason").toBe("Missing something|skipped");
});

test("R21-3 Undo forgets the reason too, and swapping asks for none", async ({ page }) => {
  await plan(page);
  await skip(page);
  await why(page).getByRole("button", { name: "No time" }).click();
  await expect.poll(note).toBe("No time|skipped");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(note).toBe("|queued");
  await page.reload();
  await expect(page.locator("article").first()).toBeVisible();
  await page.locator("article").first().getByRole("button", { name: "Swap" }).press("Enter");
  await page.locator("[data-swap-option]").filter({ hasText: /Overnight oats|Lentil soup|Tuna white bean|Turkey taco/ }).first().getByRole("button").click();
  await expect(message(page)).toContainText("Swapped");
  await expect(why(page)).toHaveCount(0);
});

/* ------------------------------------------------------------------- History --- */

test("R21-4 Claude gets the whole history, condensed, with the reasons", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  disliked();
  for (const [key, rating] of [["mon-dinner", 5], ["tue-lunch", 4]]) sql(`update plan_meals set status = 'done', rating = ${rating} where plan_key = '${key}'`);
  sql(`update plan_meals set status = 'skipped', note = 'No time' where plan_key = 'mon-snack'`);
  await checkin(page);
  await expect(page.getByRole("region", { name: "Last week" })).toContainText("No time");
  const text = await copied(page);
  const lines = text.split("\n");
  const from = lines.indexOf("My meal history, newest first:");
  expect(from).toBeGreaterThan(-1);
  const history = lines.slice(from + 1, lines.indexOf("", from));
  const line = (name: string) => history.find((l) => l.startsWith(`- ${name}: `)) ?? "";
  expect(line(title("mon-dinner"))).toMatch(/: dinner, made 1×, last [A-Z][a-z]{2} \d+, rated 5\/5$/);
  expect(line("Sardine bake"), "from weeks ago").toBe("- Sardine bake: dinner, made 1×, last Nov 3, rated 2/5");
  expect(line(title("mon-snack"))).toMatch(/: skipped 1×, last [A-Z][a-z]{2} \d+ \(no time\)$/);
  expect(history.at(-1), "oldest last").toContain("Sardine bake");
  expect(text).toMatch(new RegExp(`${title("mon-snack").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} — skipped \\(no time\\)`));
  expect(text).toContain("Use up my leftovers in the first two days of the week. On each meal that uses one, name it in \"uses_up\"");
  expect(text).toMatch(/fresh food that spoils fast, .* in the first half of the week/);
  expect(text).toMatch(/If I said why I skipped it, go by that: "no time" means I still want it.*"missing something" means plan it again.*"not feeling it" means give it a rest/);
  expect(text).toMatch(/"My meal history", if listed above, is everything I've made or skipped, with the stars I last gave it\. Use it to see what I've been liking lately\. It's fine to bring back something I had in the last few weeks, but don't lean on the same few favorites every week\./);
  // Ellie, Jan 1: "it's totally fine to bring back a dinner from the last 3 weeks."
  expect(text).not.toMatch(/Don't bring back a dinner|(three|3) weeks|21 days/i);
  // Ellie, Dec 31: "I don't want to say why. That's unnecessary."
  expect(text).not.toMatch(/say why you|explain why/i);
});

test("R21-4 a dish taken off the list is out of the copy at once", async ({ page }) => {
  disliked();
  await checkin(page);
  const told = (t: string) => t.split("Plan my next week from this")[0];
  expect(told(await copied(page))).toContain("Liver and onions");
  await page.getByRole("button", { name: "About me", exact: true }).click();
  await page.getByRole("button", { name: /^Don’t plan again/ }).click();
  await page.getByRole("radiogroup", { name: "Plan Liver and onions again?" }).getByRole("radio", { name: "See again" }).click();
  await expect.poll(verdicts).not.toContain("liver");
  await expect.poll(async () => told(await copied(page))).not.toContain("Liver and onions");
});

/* ------------------------------------------------------------- Small phones --- */

test("R21-5 the fig on Make and History stands clear of the words on the smallest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await plan(page);
  for (const name of ["Make", "History"]) {
    await page.getByRole("tab", { name }).click();
    await page.waitForTimeout(600);
    const word = (await page.getByRole("tab", { name }).getByText(name).boundingBox())!;
    // The drawing has air around it: the fig itself ends four fifths of the way across.
    const fig = (await page.locator("[data-tab-fig] svg").boundingBox())!;
    expect(word.x - (fig.x + fig.width * 0.82), name).toBeGreaterThanOrEqual(2);
  }
});

/* ------------------------------------------------- A whole week, used for real --- */

test("R21-6 Last week has one card for a dish, which says how often and is left out as one", async ({ page }) => {
  const again = title("mon-lunch");
  sql(`update plan_meals set status = 'done', rating = 3 where plan_key = 'mon-lunch'`);
  sql(`update plan_meals set status = 'done', rating = 5 where title = '${again}' and plan_key = 'thu-lunch'`);
  sql(`update plan_meals set status = 'skipped', note = 'No time' where title = '${again}' and plan_key = 'fri-lunch'`);
  sql(`update plan_meals set status = 'skipped' where plan_key in ('mon-snack', 'tue-snack')`);
  await checkin(page);
  const last = page.getByRole("region", { name: "Last week" });
  const group = page.getByRole("radiogroup", { name: `Plan ${again} again?` });
  await expect(group).toHaveCount(1);
  const card = last.locator("li").filter({ has: group });
  await expect(card.locator("[data-often]")).toHaveText("Made 2×, skipped once (no time)");
  await expect(card.getByRole("img", { name: "5 out of 5 stars" }), "the newest stars").toBeVisible();
  await expect(last.locator("[data-missed]").filter({ hasText: title("mon-snack") }).locator("[data-often]")).toHaveText("2×");
  if (process.env.SHOTS) await last.screenshot({ path: `${process.env.SHOTS}/last-week-dishes.png` });
  const at = (await card.getByText(again).boundingBox())!;
  await page.mouse.move(at.x + at.width - 5, at.y + 5);
  await page.mouse.down();
  await page.mouse.move(at.x - 90, at.y + 5, { steps: 10 });
  await page.mouse.up();
  await card.getByRole("button", { name: "Remove" }).click();
  await expect(card.locator("[data-often]"), "only the time it was skipped is left").toHaveCount(0);
  await expect(card).toContainText("Skipped");
});

test("R21-6 a dish and its leftover are one card, and skips aren't added to swaps", async ({ page }) => {
  const dish = title("tue-dinner");
  sql(`update plan_meals set status = 'done', rating = 4 where plan_key in ('tue-dinner', 'wed-lunch')`);
  const snack = title("mon-snack");
  sql(`update plan_meals set status = 'swapped', swapped_to = (select id from plan_meals where plan_key = 'mon-dinner') where plan_key = 'mon-snack'`);
  sql(`update plan_meals set status = 'skipped' where plan_key = 'tue-snack' and title = '${snack}'`);
  await checkin(page);
  const last = page.getByRole("region", { name: "Last week" });
  const card = last.locator("li").filter({ has: page.getByRole("radiogroup", { name: `Plan ${dish} again?` }) });
  await expect(card).toHaveCount(1);
  await expect(card.locator("[data-often]")).toHaveText("Made 2×");
  await expect(last.getByText(title("wed-lunch"), { exact: true })).toHaveCount(0);
  const missed = last.locator("[data-missed]").filter({ hasText: snack });
  await expect(missed).toHaveCount(1);
  await expect(missed.locator("[data-often]")).toHaveCount(0);
});

test("R21-6 a leftover's stars count for the dish it's from", async ({ page }) => {
  const dish = title("tue-dinner");
  sql(`update plan_meals set status = 'done', rating = 1 where plan_key = 'wed-lunch'`);
  await checkin(page);
  const last = page.getByRole("region", { name: "Last week" });
  await expect(last.getByRole("radiogroup", { name: `Plan ${dish} again?` }).getByRole("radio", { name: "No more" })).toBeChecked();
  const text = await copied(page);
  expect(text).toContain(`- ${dish}: lunch, made 1×`);
  expect(text).not.toContain(`- ${title("wed-lunch")}: lunch, made`);
  await page.goto(`/account?${DS}`);
  await page.getByRole("button", { name: /^Don’t plan again/ }).click();
  await expect(page.locator("[data-no-more-list]").getByText(dish, { exact: true })).toBeVisible();
});

test("R21-7 Not now is remembered for that dish", async ({ page }) => {
  await plan(page);
  const rate = async () => {
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: /5/ }).or(dialog.getByRole("button", { name: /^5 / })).first().click();
    await dialog.getByRole("button", { name: "Done" }).click();
  };
  const card = () => page.locator("article").filter({ hasText: "Chicken, farro and cucumber salad" }).first();
  await card().getByRole("button", { name: "Made it" }).press("Enter");
  await rate();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await card().getByRole("button", { name: "Made it" }).press("Enter");
  await rate();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

for (const [who, id, days] of [["another dish", 999999, 0], ["the same dish 61 days ago", null, 61]] as const) {
  test(`R21-7 Not now about ${who} doesn't stop the question`, async ({ page }) => {
    const recipe = id ?? sql("select recipe_id from plan_meals where title = 'Chicken, farro and cucumber salad' and status = 'queued' order by date limit 1");
    await page.addInitScript(([r, ago]) => localStorage.setItem("recipe-box:not-now@1", JSON.stringify({ [r]: Date.parse("2026-12-16T12:00:00") - Number(ago) * 86_400_000 })), [String(recipe), String(days)]);
    await plan(page);
    await page.locator("article").filter({ hasText: "Chicken, farro and cucumber salad" }).first().getByRole("button", { name: "Made it" }).press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "5 stars" }).click();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Not now" })).toBeVisible();
  });
}

test("R21-8 a long leftover ends on a whole word", async ({ page }) => {
  sql(`update plan_weeks set raw = '{"meals":[{"id":"${FIRST}","uses_up":["half a can of San Marzano tomatoes, opened","roasted butternut squash from Sunday night"]}]}' where id = (select max(id) from plan_weeks)`);
  await plan(page);
  await expect(page.locator("[data-meal-uses]").first()).toHaveText("Uses your half a can of San Marzano tomatoes and roasted butternut squash from Sunday");
});

test("R21-9 nothing in About me moves when last week arrives, so a tap lands where it was aimed", async ({ page }) => {
  // Last week comes from a server action, held back here as a slow connection would.
  let arrive = () => {};
  const held = new Promise<void>((done) => (arrive = done));
  await page.route("**/*", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await pinClock(page);
  await page.goto(`/plan/import?${DS}`);
  await page.getByRole("button", { name: "About me", exact: true }).click();
  const history = page.getByRole("button", { name: /^Recipe history/ });
  await expect(history).toBeVisible();
  await page.waitForTimeout(500);
  const before = (await history.boundingBox())!.y;
  arrive();
  await expect(page.getByRole("button", { name: /^Don’t plan again \d/ })).toBeVisible();
  expect((await history.boundingBox())!.y).toBe(before);
});
