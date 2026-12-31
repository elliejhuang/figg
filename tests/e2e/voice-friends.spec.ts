/**
 * Friends have voice mode too. Ellie, Dec 29: "for friends unlock the voice mode again im just sending it to a few". Needs its
 * own server with accounts on, like accounts.spec.ts. The rest of the tests cover voice mode itself:
 *
 *   ACCOUNTS=on SIGN_IN_TEST_CODE=123456 SANDBOX_DB=accounts SANDBOX_PORT=3290 npx playwright test voice-friends
 */
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { DS, SANDBOX_TODAY, watchErrors } from "./helpers";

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
    insert into recipes (id, owner_id, title, servings, method, meal_periods, plate) values (921, 72, 'Salmon rice', 2, E'Roast the salmon\\nFlake it over the rice', '{main}', 'waves');
    insert into ingredients (recipe_id, position, raw, name, selected) values (921, 0, '6 oz salmon fillet', 'salmon fillet', true);
    insert into plan_weeks (id, owner_id, week_of, raw) values (921, 72, '2026-12-14', '');
    insert into plan_meals (id, week_id, recipe_id, plan_key, date, period, title, status) values (921, 921, 921, 'a', '${SANDBOX_TODAY}', 'dinner', 'Salmon rice', 'queued');
  `);
  // The bar that only development has sits over the foot of the cooking screen.
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const hide = document.createElement("style");
    hide.textContent = "#markbot-root, nextjs-portal { display: none }";
    document.body.append(hide);
  }));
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

for (const [who, email, meal] of [["a friend", "ben@example.com", "921"], ["the first person", "ana@example.com", "\\d+"]] as const)
  test(`${who} has voice mode`, async ({ page }) => {
    await signIn(page, email);
    const errors = watchErrors(page);
    const card = await openFirst(page);
    await card.getByRole("link", { name: "Start cooking" }).click();
    await expect(page).toHaveURL(new RegExp(`/cook/${meal}`));
    await expect(page.getByRole("button", { name: "Start listening" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Show .* page$/ })).toHaveCount(3);
    expect(errors).toEqual([]);
    await page.goto("/cook/log");
    await expect(page).toHaveURL(/\/cook\/log/);
    // Let in: 503 is only the test server having no key for Claude.
    expect((await page.request.post("/api/cook/ask", { data: ASK })).status()).toBe(503);
  });

test("a friend doubles a recipe, goes through the steps and marks it made", async ({ page }) => {
  await signIn(page, "ben@example.com");
  await page.goto("/cook/921");
  const screen = page.locator("[data-cook-screen]");
  await screen.getByRole("button", { name: "Show Ingredients page" }).click();
  await expect(screen.getByRole("listitem").filter({ hasText: "Salmon fillet" })).toBeInViewport();
  // It makes 2, and opens at 1.
  await screen.getByRole("button", { name: "4 servings" }).click();
  await expect(screen.getByRole("listitem").filter({ hasText: "12 oz" })).toBeVisible();
  await screen.getByRole("button", { name: "Show Steps page" }).click();
  await expect(screen.getByRole("listitem").filter({ hasText: "Roast the salmon" })).toBeInViewport();
  await screen.getByRole("listitem").filter({ hasText: "Flake it over the rice" }).click();
  await screen.getByRole("button", { name: "Made it" }).click();
  await expect.poll(() => sql("select status from plan_meals where id = 921")).toBe("done");
});

test("someone else's meal isn't a friend's to open", async ({ page }) => {
  await signIn(page, "ben@example.com");
  await page.goto(`/cook/${sql("select min(m.id) from plan_meals m join plan_weeks w on w.id = m.week_id where w.owner_id = 1")}`);
  await expect(page.locator("[data-cook-screen]")).toHaveCount(0);
});

test("signed out, voice mode asks who you are", async ({ page }) => {
  await page.goto("/cook/next");
  await expect(page).toHaveURL(/\/sign-in/);
  expect((await page.request.post("/api/cook/ask", { data: ASK })).status()).toBe(401);
});
