/**
 * Edit profile is drawn before it wakes up, which on a slow connection is long enough to type in. What's typed by then has
 * to stay, and be saved like anything typed later.
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, profileReady, reseed, sandboxQuery as sql } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });
test.skip(process.env.ACCOUNTS === "on", "for a server with accounts off");
test.beforeEach(async ({ page }) => {
  reseed();
  sql("update people set name = 'Ana' where id = 1");
  await pinClock(page);
});

const nameBox = (page: Page) => page.getByRole("textbox", { name: "Name", exact: true });
const kept = () => sql("select name from people where id = 1");

/** Opens Edit profile with its scripts held back, so it can be seen and typed in but nothing listens yet. */
async function asleep(page: Page) {
  let wake = () => {};
  const held = new Promise<void>((r) => (wake = r));
  await page.route(/\/_next\/static\/.*\.js/, async (r) => {
    await held;
    await r.continue();
  });
  await page.goto(`/account?${DS}`, { waitUntil: "commit" });
  await expect(nameBox(page)).toHaveValue("Ana");
  await expect(page.locator("[data-profile-card]")).not.toHaveAttribute("style", /background-color/);
  return async () => {
    wake();
    await profileReady(page);
  };
}

test("a name typed before the page wakes up stays, and more can be typed after it", async ({ page }) => {
  const wake = await asleep(page);
  await nameBox(page).click();
  await nameBox(page).press("End");
  await page.keyboard.type(" Lo");
  await expect(nameBox(page)).toHaveValue("Ana Lo");
  await wake();
  await expect(nameBox(page)).toHaveValue("Ana Lo");
  await expect(nameBox(page)).toBeFocused();
  expect(kept(), "still being typed").toBe("Ana");
  await page.keyboard.type("pez");
  await expect(nameBox(page)).toHaveValue("Ana Lopez");
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page.locator("[data-profile-card] h1")).toHaveText("Ana Lopez");
  expect(kept()).toBe("Ana Lopez");
});

test("one finished before the page wakes up is saved when it does", async ({ page }) => {
  const wake = await asleep(page);
  await nameBox(page).fill("Ana Lopez");
  await nameBox(page).blur();
  await wake();
  await expect(nameBox(page)).toHaveValue("Ana Lopez");
  await expect.poll(kept).toBe("Ana Lopez");
  await expect(page.getByRole("status")).toHaveText("Name saved");
});

test("left alone, nothing is saved", async ({ page }) => {
  let posts = 0;
  page.on("request", (r) => void (r.method() === "POST" && r.url().includes("/account") && posts++));
  const wake = await asleep(page);
  await wake();
  await page.waitForTimeout(600);
  await expect(nameBox(page)).toHaveValue("Ana");
  expect(posts).toBe(0);
});

// Browsers fill boxes back in after a reload or Back, which isn't anyone typing.
for (const way of ["reload", "back"] as const)
  test(`a newer name isn't undone by the browser filling the old one back in (${way})`, async ({ page }) => {
    await page.goto(`/account?${DS}`);
    await profileReady(page);
    await nameBox(page).fill("Ana Lopez");
    await nameBox(page).blur();
    await expect.poll(kept).toBe("Ana Lopez");
    // Changed since on another phone.
    sql("update people set name = 'Bea' where id = 1");
    if (way === "reload") await page.reload();
    else {
      await page.goto(`/groceries?${DS}`);
      await page.goBack();
    }
    await profileReady(page);
    await page.waitForTimeout(600);
    expect(kept()).toBe("Bea");
    await expect(nameBox(page)).toHaveValue("Bea");
  });

test("one typed early isn't saved again on a later visit", async ({ page }) => {
  const wake = await asleep(page);
  await nameBox(page).fill("Ana Lopez");
  await wake();
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page.locator("[data-profile-card] h1")).toHaveText("Ana Lopez");
  sql("update people set name = 'Bea' where id = 1");
  await page.getByRole("link", { name: "Edit profile" }).click();
  await expect(nameBox(page)).toBeVisible();
  await page.waitForTimeout(600);
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page.locator("[data-profile-card] h1")).toBeVisible();
  await page.waitForTimeout(600);
  expect(kept()).toBe("Bea");
});

test("Back after a reload, while still typing, keeps the name", async ({ page }) => {
  await page.goto(`/profile?${DS}`);
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await nameBox(page).click();
  await nameBox(page).fill("Ana Lopez");
  await page.goBack();
  await expect(page).toHaveURL(/\/profile/);
  await expect.poll(kept).toBe("Ana Lopez");
});

test("leaving before the page wakes up keeps the name", async ({ page }) => {
  await asleep(page);
  await nameBox(page).fill("Ana Lopez");
  // No waiting for the profile to load: its scripts are held back too.
  await page.getByRole("link", { name: "Back to your profile" }).click({ noWaitAfter: true });
  await expect.poll(kept).toBe("Ana Lopez");
});

test("closing Edit profile untouched sends nothing, and other sites can't set the name", async ({ page, request, baseURL }) => {
  const sent: string[] = [];
  page.on("request", (r) => void (r.url().includes("/api/name") && sent.push(r.url())));
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await page.goto(`/profile?${DS}`);
  await page.waitForTimeout(400);
  expect(sent).toEqual([]);
  for (const site of ["cross-site", "same-site", "none"]) {
    const r = await request.post(`${baseURL}/api/name`, { data: "Mallory", headers: { "sec-fetch-site": site, "content-type": "text/plain" } });
    expect(r.status()).toBe(403);
  }
  expect(kept()).toBe("Ana");
});
