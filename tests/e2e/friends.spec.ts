/**
 * Friends, end to end. Everything but the last test needs its own server with accounts on, like accounts.spec.ts:
 *
 *   ACCOUNTS=on SIGN_IN_TEST_CODE=123456 SANDBOX_DB=accounts SANDBOX_PORT=3290 npx playwright test friends
 */
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { DS, openFig, SANDBOX_TODAY, watchErrors } from "./helpers";

const on = process.env.ACCOUNTS === "on";
const sql = (q: string) => execSync(`bash -c 'source tests/sandbox/env.sh 2>/dev/null && $PG_BIN/psql -qtA $DATABASE_URL'`, { input: q }).toString().trim();
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const LONG = "Slow roasted tomato and white bean stew with crispy sage breadcrumbs";

test.use({ viewport: { width: 390, height: 844 }, actionTimeout: 15_000 });
test.setTimeout(60_000); // each test signs in first

test.describe("with accounts on", () => {
  test.skip(!on, "needs a server with accounts on");

  test.beforeEach(async ({ page }) => {
    sql(`
      delete from people where id <> 1; delete from sessions; delete from faces;
      delete from recipes where owner_id = 1 and forked_from_id is not null; update recipes set forked_from_id = null;
      update plan_meals set status = 'queued'; update people set email = 'ana@example.com', name = 'Ana', joined_at = now(), code_sent_at = null, code_tries = 0 where id = 1;
      insert into people (id, email, name, can_invite, joined_at) values (62, 'maya@example.com', 'Maya Torres', false, now()), (63, 'jonah@example.com', 'Jonah Reid', false, now()), (64, 'dee@example.com', 'Dee Pending', false, null);
      insert into faces (person_id, fig, plate) values (62, '{"skin":"berry","inside":"yellow","background":"lilac","page":null}', 'checks');
      insert into recipes (id, owner_id, title, servings, method, notes, meal_periods, plate) values (901, 62, 'Salmon cucumber rice', 2, E'Roast the salmon\\nFlake it over the rice', 'PRIVATE note', '{main}', 'waves'), (902, 63, 'Buttermilk pancakes', 2, null, null, '{breakfast}', 'checks'), (903, 62, '${LONG}', 2, null, null, '{main}', 'slices');
      insert into ingredients (recipe_id, position, raw, name, selected) values (901, 0, '6 oz salmon fillet', 'salmon fillet', true), (901, 1, '1 cup cooked rice', 'rice', true), (901, 2, '1 cup quinoa', 'quinoa', false);
      insert into plan_weeks (id, owner_id, week_of, raw) values (901, 62, '2026-12-14', ''), (902, 63, '2026-12-14', '');
      insert into plan_meals (id, week_id, recipe_id, plan_key, date, period, title, status, rating, note) values
        (901, 901, 901, 'a', '2026-12-15', 'dinner', 'Salmon cucumber rice', 'done', 5, 'PRIVATE meal note'), (902, 902, 902, 'a', '2026-12-14', 'breakfast', 'Buttermilk pancakes', 'done', 4, null),
        (903, 901, 903, 'b', '2026-12-01', 'dinner', '${LONG}', 'done', null, null), (904, 901, 903, 'c', '2026-12-16', 'dinner', 'Not made yet', 'queued', null, null);
      insert into meal_comments (meal_id, person_id, body, created_at) values (901, 63, 'Did you use brown rice?', '2026-12-15 20:00');
      insert into meal_likes (meal_id, person_id) values (901, 63);
    `);
    await page.clock.setFixedTime(new Date(`${SANDBOX_TODAY}T12:00:00`));
    await page.goto(`/sign-in?next=%2Ffriends&${DS}`); // Markbot takes Escape for itself
    await page.getByLabel("Email").fill("ana@example.com");
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Code", { exact: true }).fill("123456");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/friends$/);
  });
  const followBoth = () => sql("insert into follows (follower_id, followed_id) values (1, 62), (1, 63)");
  const row = (page: Page, id: number) => page.locator(`[data-post="${id}"]`);
  const sheet = (page: Page, name = "Salmon cucumber rice") => page.getByRole("dialog", { name });

  test("following someone fills an empty feed, one tap each way", async ({ page }) => {
    const errors = watchErrors(page);
    await expect(page.locator('[data-tab-bar] [aria-current="page"]')).toHaveText("Friends");
    await expect(page.getByText("See what friends are cooking")).toBeVisible();
    await page.getByRole("link", { name: "Find people" }).last().click();
    await expect(page.locator("[data-person]")).toHaveCount(2); // not herself, nor someone who hasn't joined
    await page.getByRole("searchbox", { name: "Name" }).fill("maya");
    await expect(page.locator("[data-person]")).toHaveCount(1);
    await page.getByRole("button", { name: "Follow Maya Torres" }).click();
    await expect(page.getByRole("button", { name: "Following Maya Torres" })).toBeVisible();
    await expect.poll(() => sql("select followed_id from follows where follower_id = 1")).toBe("62");
    await page.getByRole("searchbox", { name: "Name" }).fill("zzz");
    await expect(page.getByText("Nobody called “zzz” on Figg.")).toBeVisible();
    await page.getByRole("link", { name: "Back to Friends" }).click();
    await expect(page.locator("[data-post]")).toHaveCount(2);
    await expect(row(page, 901)).toContainText("Yesterday");
    await expect(row(page, 903)).toContainText(/Dec 1(?!\d)/);
    await expect(page.getByText("Not made yet")).toHaveCount(0);
    await row(page, 901).getByRole("link", { name: "Maya Torres" }).click();
    await page.getByRole("button", { name: "Following Maya Torres" }).click();
    await expect(page.getByRole("button", { name: "Follow Maya Torres" })).toBeVisible();
    await expect.poll(() => sql("select count(*) from follows")).toBe("0");
    expect(errors).toEqual([]);
  });

  test("the feed is on plain white with a small whole plate on the right, and a like stays", async ({ page }) => {
    const errors = watchErrors(page); // the server is on another day here, as it is every evening in New York
    followBoth();
    await page.goto(`/friends?${DS}`);
    await expect(page.locator("[data-post]")).toHaveCount(3);
    await expect(row(page, 901).locator("[data-plate]")).toBeVisible();
    const plate = (await row(page, 901).locator("[data-plate]").boundingBox())!;
    expect(Math.round(plate.width)).toBe(124);
    expect(Math.round(plate.x + plate.width)).toBe(370);
    await expect(row(page, 901)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const like = row(page, 901).getByRole("button", { name: /^Like Salmon/ });
    await expect(like).toHaveText("1");
    await like.click();
    await expect(like).toHaveText("2");
    await expect.poll(() => sql("select count(*) from meal_likes where meal_id = 901")).toBe("2");
    await page.goto(`/friends?${DS}`);
    await expect(like).toHaveAttribute("aria-pressed", "true");
    await like.click();
    await expect(like).toHaveText("1");
    await expect.poll(() => sql("select count(*) from meal_likes where meal_id = 901")).toBe("1");
    expect(errors).toEqual([]);
  });

  test("a meal opens on the recipe, then a line and a label, then the comments", async ({ page }) => {
    followBoth();
    await page.goto(`/friends?${DS}`);
    await row(page, 901).getByRole("button", { name: /^Salmon cucumber rice/ }).click();
    const s = sheet(page);
    await expect(s.getByText("salmon fillet")).toBeVisible();
    await expect(s.getByText("For 1 serving · recipe makes 2")).toBeVisible();
    await expect(s.getByText("quinoa")).toHaveCount(0); // a swap Maya didn't use
    const comments = s.getByRole("region", { name: "Comments" });
    await expect(comments).toHaveCSS("border-top-width", "1px");
    await expect(comments.getByRole("heading", { name: "Comments" })).toBeVisible();
    // Both at once: it's still sliding up.
    expect(await s.evaluate((el) => el.querySelector("section")!.getBoundingClientRect().top - el.querySelector("li:last-child")!.getBoundingClientRect().bottom)).toBeGreaterThan(0);
    await s.getByRole("tab", { name: "Steps" }).click();
    await expect(s.getByText("Flake it over the rice")).toBeVisible();
    await expect(comments).toContainText("Did you use brown rice?");
    await expect(page.getByText("PRIVATE")).toHaveCount(0);
    expect(await page.content()).not.toContain("PRIVATE");

    await s.getByRole("textbox", { name: "Add a comment" }).fill("Making this on Tuesday");
    await s.getByRole("button", { name: "Post" }).click();
    await expect(comments.locator("[data-comment]")).toHaveCount(2);
    await expect(s.getByRole("textbox", { name: "Add a comment" })).toHaveValue("");
    await expect(s.getByRole("textbox", { name: "Add a comment" })).toBeFocused();
    // Jonah's isn't hers to delete. Her own takes two taps.
    await expect(comments.getByRole("button", { name: /^Delete comment/ })).toHaveCount(1);
    await comments.getByRole("button", { name: /^Delete comment/ }).dblclick(); // a double tap only asks
    await expect(comments.getByRole("button", { name: "Tap again to delete" })).toBeVisible();
    await page.waitForTimeout(500);
    expect(sql("select count(*) from meal_comments")).toBe("2");
    await comments.getByRole("button", { name: "Tap again to delete" }).click();
    await expect(comments.locator("[data-comment]")).toHaveCount(1);
    await expect.poll(() => sql("select count(*) from meal_comments")).toBe("1");

    await page.keyboard.press("Escape");
    await expect(s).toHaveCount(0);
  });

  test("two comments deleted quickly both stay gone, and the feed's count follows", async ({ page }) => {
    followBoth();
    sql("insert into meal_comments (meal_id, person_id, body) values (901, 1, 'First of mine'), (901, 1, 'Second of mine')");
    await page.goto(`/friends?${DS}`);
    await expect(row(page, 901).getByRole("button", { name: /^Comments on/ })).toHaveText("3");
    await row(page, 901).getByRole("button", { name: /^Comments on/ }).click();
    const s = sheet(page);
    await expect(s.locator("[data-comment]")).toHaveCount(3);
    await page.route("**/friends*", async (r) => { // a slow phone line
      if (r.request().method() === "POST") await new Promise((go) => setTimeout(go, 3000));
      await r.continue();
    });
    for (const mine of ["First of mine", "Second of mine"]) {
      const c = s.locator("[data-comment]").filter({ hasText: mine });
      await c.getByRole("button").click();
      await page.waitForTimeout(450);
      await c.getByRole("button", { name: "Tap again to delete" }).click();
    }
    // Typing goes on while they finish, and none of it is lost.
    await s.getByRole("textbox", { name: "Add a comment" }).pressSequentially("Typing while it's slow", { delay: 250 });
    await expect.poll(() => sql("select count(*) from meal_comments"), { timeout: 15_000 }).toBe("1");
    await page.waitForTimeout(1200);
    await expect(s.getByRole("textbox", { name: "Add a comment" })).toHaveValue("Typing while it's slow");
    await expect(s.locator("[data-comment]")).toHaveCount(1);
    await s.getByRole("button", { name: "Close" }).click();
    await expect(row(page, 901).getByRole("button", { name: /^Comments on/ })).toHaveText("1");
  });

  test("a comment that can't be saved stays in the box", async ({ page }) => {
    followBoth();
    await page.goto(`/friends?${DS}`);
    await row(page, 901).getByRole("button", { name: /^Comments on/ }).click();
    const box = sheet(page).getByRole("textbox", { name: "Add a comment" });
    await box.fill("Looks great");
    await page.context().setOffline(true);
    await sheet(page).getByRole("button", { name: "Post" }).click();
    await expect(page.getByText("Couldn’t save that. Try again.")).toBeVisible();
    await expect(box).toHaveValue("Looks great");
    await page.context().setOffline(false);
    await sheet(page).getByRole("button", { name: "Post" }).click();
    await expect(sheet(page).locator("[data-comment]")).toHaveCount(2);
  });

  test("Save recipe makes her own copy, once, without the notes", async ({ page }) => {
    followBoth();
    await page.goto(`/friends?${DS}`);
    await row(page, 901).getByRole("button", { name: /^Salmon cucumber rice/ }).click();
    await sheet(page).getByRole("button", { name: "Save recipe" }).click();
    await expect(sheet(page).getByRole("link", { name: "Saved" })).toBeVisible();
    expect(sql("select count(*), max(notes) from recipes where owner_id = 1 and forked_from_id = 901")).toBe("1|");
    const copy = sql("select id from recipes where owner_id = 1 and forked_from_id = 901");
    expect(sql(`select string_agg(raw, ', ' order by position) from ingredients where recipe_id = ${copy}`)).toBe("6 oz salmon fillet, 1 cup cooked rice, 1 cup quinoa");
    await sheet(page).getByRole("link", { name: "Saved" }).click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${copy}$`));
  });

  test("saving one like a recipe of her own asks first, and the sheet stays open behind", async ({ page }) => {
    followBoth();
    sql("delete from recipes where id = 990; insert into recipes (id, owner_id, title, servings, meal_periods) values (990, 1, 'Buttermilk pancakes', 2, '{breakfast}')");
    await page.goto(`/friends?${DS}`);
    await row(page, 902).getByRole("button", { name: /^Buttermilk pancakes/ }).click();
    const s = sheet(page, "Buttermilk pancakes");
    await s.getByRole("button", { name: "Save recipe" }).click();
    const box = page.getByRole("dialog", { name: "You already have this one" });
    await expect(box).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
    await page.waitForTimeout(500); // longer than the sheet takes to leave
    await expect(s).toBeVisible();
    await s.getByRole("button", { name: "Save recipe" }).click();
    await box.getByRole("button", { name: "Add as a new recipe" }).click();
    await expect(s.getByRole("link", { name: "Saved" })).toBeVisible();
    sql("delete from recipes where id = 990");
  });

  test("a friend's profile is like her own, with Follow exactly where Edit profile is", async ({ page }) => {
    await page.goto("/friends/62");
    await expect(page.getByRole("heading", { level: 1, name: "Maya Torres" })).toBeVisible();
    await expect(page.getByText("2 meals")).toBeVisible();
    await expect(page.locator("[data-page-color]")).toHaveCSS("background-color", rgb("#e8d8ee"));
    const follow = page.getByRole("button", { name: "Follow Maya Torres" });
    const at = (await follow.boundingBox())!;
    const white = (await page.locator("[data-profile-sheet]").boundingBox())!;
    expect(at.y).toBeGreaterThan(white.y); // on the white, beside the fig
    await follow.click();
    await expect(page.getByRole("button", { name: "Following Maya Torres" })).toHaveCSS("background-color", rgb("#e8e8ed"));
    await page.locator('[data-made="901"]').click();
    await expect(sheet(page).getByRole("heading", { name: "Comments" })).toBeVisible();
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(sheet(page)).toHaveCount(0);

    await page.goto("/profile");
    const edit = page.getByRole("link", { name: "Edit profile" });
    await expect(edit).toHaveCSS("background-color", rgb("#e8e8ed"));
    expect(await edit.boundingBox()).toEqual(at);
    await page.goto("/friends/1");
    await expect(page).toHaveURL(/\/profile$/);
    for (const path of ["/friends/64", "/friends/nope", "/friends/99999999999"]) {
      await page.goto(path);
      await expect(page.getByText("That's not here anymore"), path).toBeVisible();
    }
  });

  test("the fig she picks is the one others see, and an older phone takes it instead of undoing it", async ({ page, browser, baseURL }) => {
    const KEY = "recipe-box:profile-fig@1";
    const pick = async (on: Page, skin: string) => {
      await on.goto("/account");
      await openFig(on);
      await on.getByRole("radiogroup", { name: "Skin" }).getByRole("radio", { name: skin }).click();
      await expect.poll(() => sql("select fig from faces where person_id = 1")).toContain(`"skin":"${skin.toLowerCase()}"`);
    };
    await pick(page, "Green");
    const other = await browser.newContext({ baseURL, storageState: { cookies: await page.context().cookies(), origins: [] } });
    try {
      // A new phone gets the fig back, also when Profile is what's opened first.
      const phone = await other.newPage();
      await phone.goto("/profile");
      await expect.poll(() => phone.evaluate((k) => localStorage.getItem(k), KEY)).toContain('"skin":"green"');
      await pick(phone, "Blue");
    } finally {
      await other.close();
    }
    await page.goto("/friends");
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), KEY)).toContain('"skin":"blue"');
    await page.waitForTimeout(800); // longer than it waits to save
    expect(sql("select fig from faces where person_id = 1")).toContain('"skin":"blue"');
  });

  test("a fig made on this phone before accounts isn't lost to a plate picked on another", async ({ page }) => {
    const saved = () => sql("select plate || ' ' || coalesce(fig, 'none') from faces where person_id = 1");
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (k.startsWith("recipe-box:profile-")) localStorage.removeItem(k);
      localStorage.setItem("recipe-box:profile-fig@1", '{"skin":"berry","inside":"pink","background":"sky","page":null}');
    });
    sql("insert into faces (person_id, plate) values (1, 'checks') on conflict (person_id) do update set fig = null, plate = 'checks', updated_at = now()");
    await page.goto(`/friends?${DS}`);
    await expect.poll(saved).toMatch(/^checks .*"skin":"berry"/);
    expect(await page.evaluate(() => [localStorage.getItem("recipe-box:profile-plate@1"), localStorage.getItem("recipe-box:profile-fig@1")])).toEqual(["checks", expect.stringContaining("berry")]);
  });

  test("a plate taken off while it can't be saved stays off, and is saved the next time", async ({ page }) => {
    const plate = () => sql("select coalesce(plate, 'none') from faces where person_id = 1");
    await page.evaluate(() => localStorage.setItem("recipe-box:profile-plate@1", "vine"));
    await page.goto("/friends");
    await expect.poll(plate).toBe("vine");
    await expect.poll(() => page.evaluate(() => localStorage.getItem("recipe-box:profile-face-saved@1"))).toContain("vine"); // the phone has heard
    await page.route("**/friends*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
    await page.evaluate(() => localStorage.removeItem("recipe-box:profile-plate@1"));
    await page.goto("/friends");
    await page.waitForTimeout(900);
    expect(plate()).toBe("vine");
    await page.unroute("**/friends*");
    await page.goto("/friends");
    await expect.poll(plate).toBe("none");
    expect(await page.evaluate(() => localStorage.getItem("recipe-box:profile-plate@1"))).toBeNull();
  });

  test("long names and titles stay inside a small phone", async ({ page }) => {
    followBoth();
    sql("update people set name = 'Maximiliana Montgomery-Featherstonehaugh' where id = 62");
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ["/friends", "/friends/find", "/friends/62"]) {
      await page.goto(path);
      await expect(page.getByText("Maximiliana Montgomery-Featherstonehaugh").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    }
    await page.locator('[data-made="903"]').click();
    const s = sheet(page, LONG);
    await expect(s.getByText("No ingredients yet.")).toBeVisible();
    expect(await s.evaluate((el) => [...el.querySelectorAll("*")].every((c) => c.getBoundingClientRect().right <= innerWidth + 1))).toBe(true);
  });
});

test("with accounts off there's no Friends tab and no Friends page", async ({ page }) => {
  test.skip(on, "for the server without accounts");
  await page.goto("/");
  await expect(page.locator("[data-tab-bar] a")).toHaveCount(3);
  // The words, not the number: the page has already started by the time it finds out, so that says 200.
  for (const path of ["/friends", "/friends/find", "/friends/1"]) {
    await page.goto(path);
    await expect(page.getByText("That's not here anymore"), path).toBeVisible();
  }
});
