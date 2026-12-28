/**
 * Ellie, Dec 27: the top of the profile "should be like an account", with her name and "like 7 meals", and "an edit
 * profile button ... that's like edit and then it brings you to another page. That should be where you do most of your
 * edit stuff." This is how the app runs today, with accounts off; accounts.spec.ts covers them on.
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery as sql, watchErrors } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });
test.skip(process.env.ACCOUNTS === "on", "for a server with accounts off");
test.beforeEach(async ({ page }) => {
  reseed();
  sql("update people set name = null, email = 'private@example.com' where id = 1");
  await pinClock(page);
});

const named = (name: string) => sql(`update people set name = '${name}' where id = 1`);
const card = (page: Page) => page.locator("[data-profile-card]");
const nameBox = (page: Page) => page.getByRole("textbox", { name: "Name", exact: true });

test("the profile opens on a card with the name, the meals made and Edit profile, which opens its own page", async ({ page }) => {
  named("Ana Lopez");
  sql("update plan_meals set status = 'done' where plan_key in ('mon-snack', 'tue-dinner')");
  await page.goto(`/?${DS}`);
  await page.getByRole("link", { name: "Your profile" }).click();
  await expect(card(page).getByRole("heading", { level: 1, name: "Ana Lopez" })).toBeVisible();
  await expect(card(page).getByText("2 meals", { exact: true })).toBeVisible();
  // Looking and editing are apart: nothing on this page changes the photo.
  await expect(page.getByRole("button", { name: "Change photo" })).toHaveCount(0);
  await card(page).getByRole("link", { name: "Edit profile" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { level: 1, name: "Edit profile" })).toBeAttached();
  await expect(nameBox(page)).toHaveValue("Ana Lopez");
  await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
  for (const field of ["Weight", "Food I like", "Food I avoid"]) await expect(page.getByLabel(field)).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Activity" })).toBeVisible();
});

test("one meal is a meal, and with none made there's no count", async ({ page }) => {
  await page.goto(`/profile?${DS}`);
  await expect(card(page)).toBeVisible();
  await expect(card(page).getByText(/\bmeals?\b/)).toHaveCount(0);
  sql("update plan_meals set status = 'done' where plan_key = 'mon-snack'");
  await page.reload();
  await expect(card(page).getByText("1 meal", { exact: true })).toBeVisible();
});

test("a name typed and left with Back is on the card, and still there later", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/profile?${DS}`);
  // Nobody has said their name yet.
  await expect(card(page).getByRole("heading", { level: 1, name: "Your profile" })).toBeVisible();
  await card(page).getByRole("link", { name: "Edit profile" }).click();
  await expect(nameBox(page)).toHaveAttribute("placeholder", "Your name");
  const box = (await nameBox(page).boundingBox())!;
  expect(box.width).toBeGreaterThan(100); // the empty name can be seen and tapped
  await nameBox(page).fill("Ana Lopez");
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page).toHaveURL(/\/profile/);
  await expect(card(page).getByRole("heading", { level: 1 })).toHaveText("Ana Lopez");
  await page.reload();
  await expect(card(page).getByRole("heading", { level: 1 })).toHaveText("Ana Lopez");
  expect(sql("select name from people where id = 1")).toBe("Ana Lopez");
  expect(errors).toEqual([]);
});

test("a name that can't be saved says so and stays, and Back still works after that", async ({ page }) => {
  named("Ana");
  await page.goto(`/account?${DS}`);
  await page.route("**/account*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await nameBox(page).fill("Ana Lopez");
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("That didn’t go through");
  await expect(nameBox(page)).toHaveValue("Ana Lopez");
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page).toHaveURL(/\/profile/);
});

test("the photo and About me are edited there, and the card shows the photo", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await page.getByLabel("Food I avoid").fill("cilantro");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Change photo" }).click();
  await (await chooser).setFiles({ name: "me.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#dde8d0"/></svg>') });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("[data-profile-photo] img")).toBeVisible();
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(card(page).locator("img")).toBeVisible();
  await page.goto(`/plan/import?${DS}`);
  await page.getByRole("button", { name: "About me", exact: true }).click();
  await expect(page.getByLabel("Food I avoid")).toHaveValue("cilantro");
});

test("without accounts there's no email, invite, sign out or delete", async ({ page }) => {
  const html = await (await page.request.get("/account")).text();
  expect(html).not.toContain("private@example.com");
  await page.goto(`/account?${DS}`);
  await expect(page.getByRole("button", { name: "Change photo" })).toBeVisible();
  await expect(page.getByLabel("Their email")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign out|Delete account|^Invite/ })).toHaveCount(0);
});

for (const name of ["W".repeat(40), "Maximiliana Featherstonehaugh de la Cruz"])
  test(`a long name stays inside the page: ${name.slice(0, 11)}`, async ({ page }) => {
    named(name);
    for (const path of ["/profile", "/account"]) {
      await page.goto(`${path}?${DS}`);
      await expect(path === "/profile" ? card(page) : nameBox(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    }
    await page.goto(`/profile?${DS}`);
    // How far the name's own words stop short of the card's edge. The page can swap the card for a
    // fresh copy while it settles, and a card that's been taken away measures 0 wide, so ask again.
    await expect
      .poll(() =>
        card(page).evaluate((el) => {
          const words = document.createRange();
          words.selectNodeContents(el.querySelector("h1")!);
          const box = words.getBoundingClientRect();
          return el.isConnected && box.width ? el.getBoundingClientRect().right - box.right : -1;
        }),
      )
      .toBeGreaterThanOrEqual(19.5);
  });
