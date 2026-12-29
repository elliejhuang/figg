/** Dec 28: what the separate check of the profile card found. A name is never lost, and Plan next week doesn't jump. */
import { expect, test, type Page } from "@playwright/test";
import { DS, openFig, pinClock, profileReady, reseed, sandboxQuery as sql } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });
test.skip(process.env.ACCOUNTS === "on", "for a server with accounts off");
test.beforeEach(async ({ page }) => {
  reseed();
  sql("update people set name = 'Ana' where id = 1");
  await pinClock(page);
});

const nameBox = (page: Page) => page.getByRole("textbox", { name: "Name", exact: true });
const kept = () => sql("select name from people where id = 1");
/** Every save takes this long to reach the server, or never does. */
const saves = (page: Page, how: number | "fail") =>
  page.route("**/account*", async (r) => {
    if (r.request().method() !== "POST") return r.continue();
    if (how === "fail") return r.abort();
    await new Promise((done) => setTimeout(done, how));
    await r.continue();
  });

test("Back waits for a slow save, so the card shows the new name on arrival", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await saves(page, 1500);
  await nameBox(page).fill("Ana Lopez");
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await page.waitForURL(/\/profile/);
  await page.locator("[data-profile-card] h1").waitFor();
  expect(await page.locator("[data-profile-card] h1").textContent()).toBe("Ana Lopez");
});

test("changed and changed back while the first save is on its way: the name on screen is the one that's kept", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await saves(page, 1200);
  await nameBox(page).fill("Bea");
  await nameBox(page).blur();
  await nameBox(page).fill("Ana");
  await nameBox(page).blur();
  await page.waitForTimeout(4000);
  await expect(nameBox(page)).toHaveValue("Ana");
  expect(kept()).toBe("Ana");
});

test("picking a plate doesn't hide that the name wasn't saved", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await saves(page, "fail");
  await nameBox(page).fill("Ana Lopez");
  await nameBox(page).blur();
  const warning = page.getByRole("main").getByRole("alert");
  await expect(warning).toContainText("That didn’t go through");
  await openFig(page);
  await page.getByRole("radio", { name: "Petals" }).or(page.getByRole("button", { name: "Petals" })).first().click();
  await page.waitForTimeout(500);
  await expect(warning).toContainText("That didn’t go through");
});

test("leaving with the browser's Back while still typing keeps the name", async ({ page }) => {
  await page.goto(`/profile?${DS}`);
  await profileReady(page);
  await page.getByRole("link", { name: "Edit profile" }).click();
  await nameBox(page).click();
  await nameBox(page).fill("Ana Lopez");
  await page.goBack();
  await expect(page).toHaveURL(/\/profile/);
  await expect.poll(kept).toBe("Ana Lopez");
});

test("a Back tap that leaves the name box focused still saves it", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await nameBox(page).click();
  await nameBox(page).fill("Ana Lopez");
  await page.getByRole("link", { name: "Back to your profile" }).evaluate((a: HTMLElement) => a.click());
  await expect(page).toHaveURL(/\/profile/);
  expect(kept()).toBe("Ana Lopez");
});

test("Plan next week: nothing below moves when last week arrives", async ({ page }) => {
  let go = () => {};
  const held = new Promise<void>((r) => (go = r));
  await page.route("**/plan/import*", async (r) => {
    if (r.request().method() === "POST") await held;
    await r.continue();
  });
  await page.goto(`/plan/import?${DS}`);
  const below = page.getByRole("textbox", { name: "How last week went" });
  await expect(below).toBeVisible();
  await page.waitForTimeout(800);
  const before = (await below.boundingBox())!.y;
  go();
  await expect(page.getByText("No meals marked made yet.")).toBeVisible();
  expect(Math.abs((await below.boundingBox())!.y - before)).toBeLessThanOrEqual(1);
});
