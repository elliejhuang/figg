/**
 * Feedback round 19 (2026-12-30), signing in: inviting asks for a name, and the friend is greeted by it. Contract: the name
 * travels in the invite's own link (#hi=Ben) and is only ever read on the phone; typing an email never brings a name up.
 *
 *   ACCOUNTS=on SIGN_IN_TEST_CODE=123456 SANDBOX_DB=accounts SANDBOX_PORT=3290 npx playwright test feedback-r19-accounts
 */
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

test.skip(process.env.ACCOUNTS !== "on", "needs a server with accounts on");
test.describe.configure({ mode: "serial" });
const sql = (q: string) => execSync(`bash -c 'source tests/sandbox/env.sh 2>/dev/null && $PG_BIN/psql -qtA $DATABASE_URL'`, { input: q }).toString().trim();
test.use({ actionTimeout: 15_000 });
test.beforeAll(() => void sql("delete from people where id <> 1; update people set email = 'ana@example.com', name = 'Ana', code_sent_at = null, code_tries = 0 where id = 1; delete from sessions"));

async function code(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByLabel("Code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("R19-19 inviting asks for their name, and the message and link carry it", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  await page.goto("/sign-in");
  await code(page, "ana@example.com");
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  await page.goto("/account");
  await page.getByLabel("Their name").fill("Ben");
  await page.getByLabel("Their email").fill("ben@example.com");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const row = page.getByRole("listitem").filter({ hasText: "ben@example.com" });
  await expect(row).toContainText("Ben");
  await expect(row).toContainText("Hasn’t joined yet");
  await row.getByRole("button", { name: /Send the invite/ }).click();
  await expect(page.getByText("Invite copied")).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^Hi Ben/);
  expect(text).toContain("/sign-in#hi=Ben");
  expect(text).toContain("ben@example.com");
});

test("R19-19b the link greets them by name, and the name is ready to keep", async ({ page }) => {
  await page.goto("/sign-in#hi=Ben");
  await expect(page.getByRole("heading", { name: "Hi Ben, sign in to Figg" })).toBeVisible();
  await expect(page.getByText(/Thanks for testing Figg/)).toBeVisible();
  await code(page, "ben@example.com");
  await expect(page.getByRole("heading", { name: "What’s your name?" })).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Ben");
  await page.getByLabel("Name").fill("Benji");
  await page.getByRole("button", { name: "Start cooking" }).click();
  await expect(page.locator("[data-tab-bar]")).toBeVisible();
  expect(sql("select name from people where email = 'ben@example.com'")).toBe("Benji");
});

test("R19-19c without the link there's no name to see, and a strange one is only words", async ({ page }) => {
  sql("insert into people (email, name, invited_by_id) values ('cy@example.com', 'Cy', 1)");
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in to Figg", exact: true })).toBeVisible();
  await page.getByLabel("Email").fill("cy@example.com");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page.getByText(/\bCy\b/)).toHaveCount(0);
  await page.goto("about:blank");
  await page.goto(`/sign-in#hi=${encodeURIComponent("<img src=x onerror=alert(1)> " + "a".repeat(80))}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("<img src=x");
  await expect(page.locator("h1 img")).toHaveCount(0);
  expect((await page.getByRole("heading", { level: 1 }).innerText()).length).toBeLessThan(70);
  await page.goto("about:blank");
  await page.goto("/sign-in#hi=%E0%A4%A");
  await expect(page.getByRole("heading", { name: "Sign in to Figg", exact: true })).toBeVisible();
});

for (const [w, h] of [[320, 568], [390, 844], [430, 932], [1280, 800]] as const) {
  test(`R19-24 no purple in the corner under the fig (${w}x${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/sign-in");
    await expect(page.locator("[data-peeking-fig]")).toBeVisible();
    // What's painted in the last few pixels of the corner: the fig's red inside, not its purple skin or the page.
    const shot = await page.screenshot({ clip: { x: w - 12, y: h - 12, width: 12, height: 12 } });
    const [r, g, b] = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const x = c.getContext("2d")!;
      x.drawImage(img, 0, 0);
      return [...x.getImageData(img.width - 3, img.height - 3, 1, 1).data];
    }, `data:image/png;base64,${shot.toString("base64")}`);
    expect(r, `rgb(${r}, ${g}, ${b})`).toBeGreaterThan(180);
    expect(r - b).toBeGreaterThan(60);
  });
}
