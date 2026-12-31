/**
 * Feedback round 20 (2026-12-31), with accounts on: the invite form, the hello, and what a friend sees the first time.
 *
 *   ACCOUNTS=on SIGN_IN_TEST_CODE=123456 SANDBOX_DB=accounts SANDBOX_PORT=3290 npx playwright test feedback-r20-accounts
 */
import { execSync } from "node:child_process";
import { expect, test, type Locator, type Page } from "@playwright/test";

test.skip(process.env.ACCOUNTS !== "on", "needs a server with accounts on");
test.describe.configure({ mode: "serial" });
const sql = (q: string) => execSync(`bash -c 'source tests/sandbox/env.sh 2>/dev/null && $PG_BIN/psql -qtA $DATABASE_URL'`, { input: q }).toString().trim();
test.use({ actionTimeout: 15_000 });
test.beforeAll(() => void sql("delete from people where id <> 1; update people set email = 'ana@example.com', name = 'Ana', code_sent_at = null, code_tries = 0 where id = 1; delete from sessions"));
test.beforeEach(async ({ page }) => {
  // The notes bar that only development has sits over the foot of a page.
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const hide = document.createElement("style");
    hide.textContent = "#markbot-root { display: none }";
    document.body.append(hide);
  }));
});
const box = async (l: Locator) => (await l.boundingBox())!;

async function code(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("R20-10 the invite form is two even rows and a button, and the message says hi", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  await page.goto("/sign-in");
  await code(page, "ana@example.com");
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/account");
    await expect(page.getByLabel("Their name")).toBeVisible();
    const [name, email, button] = [await box(page.getByLabel("Their name")), await box(page.getByLabel("Their email")), await box(page.getByRole("button", { name: "Invite", exact: true }))];
    expect(name.width).toBeCloseTo(email.width, 0);
    expect(button.width).toBeCloseTo(email.width, 0);
    expect(name.height).toBeCloseTo(email.height, 0);
    expect(name.height).toBeGreaterThanOrEqual(44);
    expect(name.height, "not too thick").toBeLessThanOrEqual(45);
    const line = page.getByLabel("Their name").locator("xpath=following-sibling::*[1]");
    expect((await box(line)).height, "a line between them").toBeGreaterThanOrEqual(1);
    expect(await line.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
    expect(email.y - (name.y + name.height)).toBeGreaterThanOrEqual(1);
    expect(button.y - (email.y + email.height), "room before the button").toBeGreaterThanOrEqual(12);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  if (process.env.SHOTS) await page.getByRole("region", { name: "Invite a friend" }).screenshot({ path: `${process.env.SHOTS}/invite.png` });
  await page.getByLabel("Their name").fill("Ben");
  await page.getByLabel("Their email").fill("ben@example.com");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await page.getByRole("button", { name: /Send the invite/ }).click();
  await expect(page.getByText("Invite copied")).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Hi Ben,\nWelcome to Figg!/);
  expect(text).toContain("/sign-in#hi=Ben");
  expect(text).toContain("ben@example.com");
});

test("R20-11 the hello, then a first visit that starts with their fig and saves it", async ({ page }) => {
  await page.goto("/sign-in#hi=Ben");
  const hello = page.getByRole("heading", { level: 1 });
  await expect(hello).toHaveText(/^Hi Ben,\s*Welcome to Figg!$/);
  expect((await hello.innerText()).split("\n").length, "on two lines").toBeGreaterThanOrEqual(2);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hello.png` });
  await code(page, "ben@example.com");
  await expect(page.getByLabel("Name")).toHaveValue("Ben");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/\/welcome/);
  await expect(page.getByRole("heading", { level: 1, name: "Hi Ben, pick your fig" })).toBeVisible();
  await expect(page.getByText(/follow/i)).toHaveCount(0);
  await page.getByRole("radiogroup", { name: "Skin" }).getByRole("radio", { checked: false }).first().click();
  await page.getByRole("button", { name: "That’s me" }).click();
  await expect.poll(() => sql("select f.fig is not null from faces f join people p on p.id = f.person_id where p.email = 'ben@example.com'")).toBe("t");
  await expect(page.getByRole("button", { name: /Save my recipes/ })).toBeVisible();
  await expect(page.getByText(/follow/i)).toHaveCount(0);
  await page.getByRole("button", { name: /Save my recipes/ }).click();
  await expect(page.locator("[data-add-sheet]")).toBeVisible();
});

test("R20-11b coming back later goes straight in", async ({ page }) => {
  await page.goto("/sign-in");
  await code(page, "ben@example.com");
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  await expect(page).not.toHaveURL(/welcome/);
});

test("R20-17 the first steps under the wheel go as they're done, and never ask to follow anyone", async ({ page }) => {
  await page.goto("/sign-in");
  await code(page, "ben@example.com");
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  await page.goto("/?view=recipes");
  const steps = page.getByRole("list", { name: "First steps" });
  await expect(steps.getByRole("listitem")).toHaveText([/Your fig/, /First recipe/, /First meal made/]);
  await expect(page.getByText(/follow/i)).toHaveCount(0);
  await expect(steps.getByRole("listitem").nth(1)).toHaveAttribute("aria-current", "step");
  // Safari's own bars leave about 664px, and the first visit is in Safari.
  await page.setViewportSize({ width: 390, height: 664 });
  const [guide, bar] = [await box(steps), await box(page.locator("[data-tab-bar]"))];
  expect(guide.y + guide.height, "clear of the bottom bar").toBeLessThanOrEqual(bar.y);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/first-steps.png` });
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await steps.getByRole("button", { name: /First recipe/ }).click();
  await expect(page.locator("[data-add-sheet]")).toBeVisible();

  const ben = sql("select id from people where email = 'ben@example.com'");
  const id = sql(`insert into recipes (owner_id, title, meal_periods) values (${ben}, 'Toast', array['breakfast','main','snack']) returning id`).split("\n")[0];
  await page.goto("/?view=recipes");
  await expect(steps.getByRole("listitem").nth(2)).toHaveAttribute("aria-current", "step");
  await steps.getByRole("button", { name: /First meal made/ }).click();
  await page.getByRole("button", { name: "I made this" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect.poll(() => sql(`select status from plan_meals where recipe_id = ${id}`)).toBe("done");
  await page.goto("/?view=recipes");
  await expect(page.getByRole("option", { name: "Toast" })).toBeAttached();
  await expect(steps).toHaveCount(0);
});
