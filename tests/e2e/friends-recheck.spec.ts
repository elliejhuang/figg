/**
 * Dec 29: two small things the last separate check of Friends found. Needs a server with accounts on, like friends.spec.ts:
 *
 *   ACCOUNTS=on SIGN_IN_TEST_CODE=123456 SANDBOX_DB=accounts SANDBOX_PORT=3290 npx playwright test friends-recheck
 */
import { execSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { DS, SANDBOX_TODAY } from "./helpers";

const sql = (q: string) => execSync(`bash -c 'source tests/sandbox/env.sh 2>/dev/null && $PG_BIN/psql -qtA $DATABASE_URL'`, { input: q }).toString().trim();

test.skip(process.env.ACCOUNTS !== "on", "needs a server with accounts on");
test.use({ viewport: { width: 390, height: 844 }, actionTimeout: 15_000 });
test.setTimeout(60_000);

test.beforeEach(async ({ page }) => {
  sql(`
    delete from people where id <> 1; delete from sessions; delete from faces;
    update people set email = 'ana@example.com', name = 'Ana', joined_at = now(), code_sent_at = null, code_tries = 0 where id = 1;
    insert into people (id, email, name, can_invite, joined_at) values (62, 'maya@example.com', 'Maya Torres', false, now());
    insert into recipes (id, owner_id, title, servings, meal_periods, plate) values (901, 62, 'Salmon cucumber rice', 2, '{main}', 'waves');
    insert into plan_weeks (id, owner_id, week_of, raw) values (901, 62, '2026-12-14', '');
    insert into plan_meals (id, week_id, recipe_id, plan_key, date, period, title, status) values (901, 901, 901, 'a', '2026-12-15', 'dinner', 'Salmon cucumber rice', 'done');
    insert into meal_comments (meal_id, person_id, body, created_at) values (901, 1, 'Mine from before', '2026-12-15 20:00');
    insert into follows (follower_id, followed_id) values (1, 62);
  `);
  await page.clock.setFixedTime(new Date(`${SANDBOX_TODAY}T12:00:00`));
  await page.goto(`/sign-in?next=%2Ffriends&${DS}`);
  await page.getByLabel("Email").fill("ana@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/friends$/);
});

test("a phone with no room for a newer fig doesn't send its old one over it", async ({ page }) => {
  const FIG = "recipe-box:profile-fig@1";
  const fig = (skin: string) => `{"skin":"${skin}","inside":"pink","background":"sky","page":null}`;
  const saved = () => sql("select fig from faces where person_id = 1");
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [FIG, fig("blue")]);
  await page.goto(`/friends?${DS}`);
  await expect.poll(saved).toContain('"skin":"blue"');
  await expect.poll(() => page.evaluate(() => localStorage.getItem("recipe-box:profile-face-saved@1"))).toContain("blue");
  sql(`update faces set fig = '${fig("green")}', updated_at = now() at time zone 'utc' + interval '1 minute' where person_id = 1`);
  // Only the fig doesn't fit.
  await page.addInitScript((k) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === k && sessionStorage.getItem("full")) throw new DOMException("full", "QuotaExceededError");
      return set.call(this, key, value);
    };
  }, FIG);
  await page.evaluate(() => sessionStorage.setItem("full", "1"));
  for (let i = 0; i < 2; i++) {
    await page.goto(`/friends?${DS}`);
    await page.waitForTimeout(1200); // longer than it waits to save
    expect(saved(), `open ${i + 1}`).toContain('"skin":"green"');
  }
  // With room again, the newer one arrives.
  await page.evaluate(() => sessionStorage.removeItem("full"));
  await page.goto(`/friends?${DS}`);
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), FIG)).toContain('"skin":"green"');
  expect(saved()).toContain('"skin":"green"');
});

test("a comment that finishes posting doesn't cancel a delete that's been started", async ({ page }) => {
  await page.goto(`/friends?${DS}`);
  await page.locator('[data-post="901"]').getByRole("button", { name: /^Salmon cucumber rice/ }).click();
  const sheet = page.getByRole("dialog", { name: "Salmon cucumber rice" });
  await expect(sheet.getByText("Mine from before")).toBeVisible();
  await page.route("**/friends*", async (r) => {
    if (r.request().method() === "POST") await new Promise((done) => setTimeout(done, 3000));
    await r.continue();
  });
  const box = sheet.getByRole("textbox", { name: "Add a comment" });
  await box.fill("New one");
  await sheet.getByRole("button", { name: "Post" }).click();
  await sheet.getByRole("button", { name: "Delete comment: Mine from before" }).click();
  await expect(sheet.getByText("New one")).toBeVisible();
  await expect(box).toHaveValue("");
  await expect(sheet.getByRole("button", { name: "Tap again to delete" })).toBeFocused();
  // With nothing else going on, the box is still ready for the next one.
  await box.fill("Another");
  await sheet.getByRole("button", { name: "Post" }).click();
  await expect(sheet.getByText("Another")).toBeVisible();
  await expect(box).toBeFocused();
});
