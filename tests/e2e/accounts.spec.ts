/**
 * Accounts, end to end: signing in, inviting, and two people on one phone. Needs its own server, because the rest of the
 * tests run without accounts:
 *
 *   ACCOUNTS=on SIGN_IN_TEST_CODE=123456 SANDBOX_DB=accounts SANDBOX_PORT=3290 npx playwright test accounts
 */
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { SANDBOX_TODAY } from "./helpers";

test.skip(process.env.ACCOUNTS !== "on", "needs a server with accounts on");
test.describe.configure({ mode: "serial" });

const sql = (q: string) => execSync(`bash -c 'source tests/sandbox/env.sh 2>/dev/null && $PG_BIN/psql -qtA $DATABASE_URL'`, { input: q }).toString().trim();

test.use({ actionTimeout: 15_000 });

test.beforeAll(() => void sql("delete from people where id <> 1; update people set email = 'ana@example.com', name = null, code_sent_at = null, code_tries = 0 where id = 1; delete from sessions"));
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${SANDBOX_TODAY}T12:00:00`));
  // The notes bar that only development has sits over the foot of a page, and takes the taps meant for "Sign out".
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const hide = document.createElement("style");
    hide.textContent = "#markbot-root { display: none }";
    document.body.append(hide);
  }));
});

async function signIn(page: Page, email: string, name?: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  if (!name) return;
  await expect(page.getByRole("heading", { name: "What’s your name?" })).toBeVisible();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Start cooking" }).click();
}

test("signed out, every page goes to sign in, and a stranger learns nothing", async ({ page, request }) => {
  await page.goto("/groceries?list=week");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fgroceries%3Flist%3Dweek$/);
  await page.getByLabel("Email").fill("nope");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Check the email address.");
  await page.getByLabel("Email").fill("stranger@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText("If stranger@example.com is invited, a code is on its way.")).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("That code didn’t work");
  expect((await request.post("/api/import", { data: { text: "x" } })).status()).toBe(401);
  // A made-up cookie gets past the door, and no further.
  await page.context().addCookies([{ name: "figg_session", value: "made-up", url: page.url() }]);
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("the first person signs in to everything they had, and a friend starts with nothing", async ({ page }) => {
  test.setTimeout(75_000);
  await page.goto("/profile");
  await signIn(page, "ana@example.com", "Ana");
  await expect(page).toHaveURL(/\/profile$/);
  await page.goto("/");
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  await expect(page.getByText("Veggie scramble on rye").or(page.getByText("Greek yogurt, berries, walnuts")).first()).toBeVisible();
  await page.evaluate(() => localStorage.setItem("recipe-box:voice-log@1", '["ana"]'));

  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Ana" })).toBeVisible();
  await page.getByRole("link", { name: "Edit profile" }).click();
  await expect(page.getByRole("heading", { name: "Edit profile" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete account" })).toHaveCount(0);
  await page.getByLabel("Their email").fill("ben@example.com");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText("ben@example.com")).toBeVisible();
  await expect(page.getByText("Hasn’t joined yet")).toBeVisible();
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Sign out" }).click()]); // ends in a full load
  await expect(page).toHaveURL(/\/sign-in$/);

  // Ben, on the same phone.
  await signIn(page, "ben@example.com", "Ben");
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  await expect(page.getByText("Veggie scramble on rye")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("recipe-box:voice-log@1"))).toBeNull();
  await page.goto("/?view=recipes");
  await page.waitForLoadState("networkidle");
  await page.goto("/groceries?list=week");
  await page.waitForLoadState("networkidle");
  const id = sql("select min(id) from recipes where owner_id = 1");
  const title = sql(`select title from recipes where id = ${id}`);
  await page.goto(`/recipes/${id}`);
  await expect(page.getByText(title)).toHaveCount(0);

  await page.goto("/account");
  await expect(page.getByLabel("Their email")).toHaveCount(0);
  // Ben's own About me, which goes from the phone with the account.
  await page.getByLabel("Food I avoid").fill("olives");
  await page.getByRole("button", { name: "Delete account" }).click();
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Delete", exact: true }).click()]); // ends in a full load
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(sql("select count(*) from people")).toBe("1");

  await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage))).not.toContain("olives");

  // Ana is back, and so is what was on the phone.
  sql("update people set code_sent_at = null");
  await signIn(page, "ana@example.com");
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("recipe-box:voice-log@1"))).toBe('["ana"]');
});

test("the photo and About me on the account page are the ones Plan next week uses", async ({ page }) => {
  sql("update people set code_sent_at = null");
  await page.goto("/account");
  await signIn(page, "ana@example.com");
  await expect(page.getByRole("heading", { name: "Edit profile" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Recipes I’ve made" })).toHaveCount(0);
  await page.getByLabel("Name").fill("Ana Maria");
  await page.getByLabel("Name").press("Enter");
  await expect(page.getByText("Name saved")).toBeVisible();
  await page.getByRole("button", { name: /^Goals/ }).click();
  await page.getByRole("button", { name: "Build muscle" }).click();
  await page.getByRole("button", { name: /^Goals/ }).click();
  // Only what's picked stays in view.
  await expect(page.getByRole("button", { name: "Build muscle" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lose fat" })).toBeHidden();
  await page.getByLabel("Food I avoid").fill("cilantro");
  // Straight out by a link, before the pause that saves.
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ana Maria");

  await page.goto("/plan/import");
  await page.getByRole("button", { name: "About me" }).click();
  await expect(page.getByLabel("Food I avoid")).toHaveValue("cilantro");
  await expect(page.getByRole("button", { name: /^Goals/ })).toContainText("Build muscle");
  await page.getByLabel("Food I like").fill("figs");
  await page.waitForTimeout(400);

  await page.goto("/account");
  await expect(page.getByLabel("Food I like")).toHaveValue("figs");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Change photo" }).click();
  await (await chooser).setFiles({ name: "me.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#dde8d0"/><circle cx="150" cy="120" r="55" fill="#7f9a6a"/><circle cx="150" cy="290" r="100" fill="#7f9a6a"/></svg>') });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("[data-profile-photo] img")).toBeVisible();
  await page.goto("/plan/import");
  await expect(page.locator("[data-profile-photo] img")).toBeVisible();
});
