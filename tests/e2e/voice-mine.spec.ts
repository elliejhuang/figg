/**
 * Ellie, Dec 29: "maybe have voice mode be a locked feature for now... just available to me". Needs its own server with
 * accounts on, like accounts.spec.ts. Without accounts the app is one person's and has voice mode, which the rest of the
 * tests cover:
 *
 *   ACCOUNTS=on SIGN_IN_TEST_CODE=123456 SANDBOX_DB=accounts SANDBOX_PORT=3290 npx playwright test voice-mine
 */
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { DS, SANDBOX_TODAY } from "./helpers";

test.skip(process.env.ACCOUNTS !== "on", "needs a server with accounts on");
test.use({ viewport: { width: 390, height: 844 }, actionTimeout: 15_000 });
test.setTimeout(60_000);

const sql = (q: string) => execSync(`bash -c 'source tests/sandbox/env.sh 2>/dev/null && $PG_BIN/psql -qtA $DATABASE_URL'`, { input: q }).toString().trim();
const ASK = { question: "Can I skip the rice?", title: "Salmon rice", servings: 2, steps: ["Roast the salmon"], step: 0, ingredients: ["6 oz salmon"] };

test.beforeEach(async ({ page }) => {
  sql(`
    delete from people where id <> 1; delete from sessions;
    update plan_meals set status = 'queued'; update people set email = 'ana@example.com', name = 'Ana', joined_at = now(), code_sent_at = null, code_tries = 0 where id = 1;
    insert into people (id, email, name, can_invite, joined_at) values (72, 'ben@example.com', 'Ben', false, now());
    insert into recipes (id, owner_id, title, servings, method, meal_periods, plate) values (921, 72, 'Salmon rice', 2, 'Roast the salmon', '{main}', 'waves');
    insert into ingredients (recipe_id, position, raw, name, selected) values (921, 0, '6 oz salmon fillet', 'salmon fillet', true);
    insert into plan_weeks (id, owner_id, week_of, raw) values (921, 72, '2026-12-14', '');
    insert into plan_meals (id, week_id, recipe_id, plan_key, date, period, title, status) values (921, 921, 921, 'a', '${SANDBOX_TODAY}', 'dinner', 'Salmon rice', 'queued');
  `);
  await page.clock.setFixedTime(new Date(`${SANDBOX_TODAY}T12:00:00`));
});

async function signIn(page: Page, email: string) {
  await page.goto(`/sign-in?${DS}`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
}

async function openFirst(page: Page) {
  const card = page.locator("article").first();
  await card.locator("[data-meal-toggle]").click();
  await expect(card.locator("[data-meal-toggle]")).toHaveAttribute("aria-expanded", "true");
  return card;
}

test("a friend has their recipe on the card, and no way into voice mode", async ({ page }) => {
  await signIn(page, "ben@example.com");
  const card = await openFirst(page);
  await expect(card).toContainText("salmon fillet");
  await expect(page.getByRole("link", { name: "Start cooking" })).toHaveCount(0);
  await expect(page.locator('a[href^="/cook"]')).toHaveCount(0);
  for (const path of ["/cook/921", "/cook/next", "/cook/log", "/cook/preview"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/:\d+\/$/);
    await expect(page.getByText("Salmon rice").first()).toBeVisible();
  }
  expect((await page.request.post("/api/cook/ask", { data: ASK })).status()).toBe(403);
});

test("the first person still has voice mode", async ({ page }) => {
  await signIn(page, "ana@example.com");
  const card = await openFirst(page);
  await card.getByRole("link", { name: "Start cooking" }).click();
  await expect(page).toHaveURL(/\/cook\/\d+/);
  await expect(page.getByRole("button", { name: "Start listening" })).toBeVisible();
  // Let in: 503 is only the test server having no key for Claude.
  expect((await page.request.post("/api/cook/ask", { data: ASK })).status()).not.toBe(403);
});

test("signed out, voice mode asks who you are", async ({ page }) => {
  await page.goto("/cook/next");
  await expect(page).toHaveURL(/\/sign-in/);
  expect((await page.request.post("/api/cook/ask", { data: ASK })).status()).toBe(401);
});
