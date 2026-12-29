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
  await page.waitForTimeout(1500);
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
    await page.waitForTimeout(1500);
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
  await page.waitForTimeout(1500);
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page.locator("[data-profile-card] h1")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(kept()).toBe("Bea");
});

test("typing is saved at each pause, and says so only once it's finished", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await nameBox(page).fill("Ana Lopez ");
  await expect.poll(kept).toBe("Ana Lopez");
  await expect(nameBox(page), "the space she's about to type after").toHaveValue("Ana Lopez ");
  await expect(nameBox(page)).toBeFocused();
  await page.waitForTimeout(300);
  await expect(page.getByText("Name saved")).toHaveCount(0);
  await nameBox(page).blur();
  await expect(page.getByText("Name saved")).toBeVisible();
});

// Not every tap on Back takes the focus out of the box first.
const tapBack = (page: Page) => page.getByRole("link", { name: "Back to your profile" }).evaluate((e: HTMLElement) => e.click());
for (const when of ["after", "during"] as const)
  test(`Back ${when} a save that fails at a pause says so before leaving`, async ({ page }) => {
    await page.goto(`/account?${DS}`);
    await profileReady(page);
    let fail = () => {};
    const tried = new Promise<void>((asked) =>
      page.route("**/account*", async (r) => {
        if (r.request().method() !== "POST") return r.continue();
        if (when === "during") await new Promise<void>((f) => { fail = f; asked(); });
        await r.abort();
        asked();
      }),
    );
    await nameBox(page).fill("Ana Lopez");
    await tried;
    const warning = page.getByRole("main").getByRole("alert");
    if (when === "after") {
      await page.waitForTimeout(300);
      await expect(warning, "nothing is said in the middle of typing").toHaveCount(0);
    }
    await expect(nameBox(page)).toBeFocused();
    await tapBack(page);
    fail();
    await expect(warning).toContainText("That didn’t go through");
    await expect(page).toHaveURL(/\/account/);
    await expect(nameBox(page)).toHaveValue("Ana Lopez");
  });

test("a pause with the box empty saves nothing and complains about nothing", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await nameBox(page).fill("");
  await page.waitForTimeout(1500);
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  expect(kept()).toBe("Ana");
});

test("Back after a reload, with the name still being typed, keeps it", async ({ page }) => {
  await page.goto(`/profile?${DS}`);
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await nameBox(page).click();
  await nameBox(page).fill("Ana Lopez");
  await expect.poll(kept).toBe("Ana Lopez");
  await page.goBack();
  await expect(page.locator("[data-profile-card] h1")).toHaveText("Ana Lopez");
  expect(kept()).toBe("Ana Lopez");
});

/* What a page sends as it closes. A busy browser can drop it on the way, so these check that it's sent, and the route on its own. */
const listen = (page: Page) =>
  page.addInitScript(() => {
    const send = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, body) => {
      sessionStorage.setItem("sent", JSON.stringify([...JSON.parse(sessionStorage.getItem("sent") ?? "[]"), [String(url), body]]));
      return send(url, body);
    };
  });
const sent = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("sent") ?? "[]"));

test("closing right after the last letter sends the name", async ({ page }) => {
  await listen(page);
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await nameBox(page).fill("Ana Lopez");
  await page.goto(`/groceries?${DS}`);
  expect(await sent(page)).toEqual([["/api/name", "Ana Lopez"]]);
});

test("closing with a second name waiting behind the first sends the second", async ({ page }) => {
  await listen(page);
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await page.route("**/account*", (r) => (r.request().method() === "POST" ? undefined : r.continue()));
  await nameBox(page).fill("Bea");
  await nameBox(page).blur();
  await nameBox(page).fill("Cleo");
  await nameBox(page).blur();
  await page.goto(`/groceries?${DS}`);
  expect(await sent(page)).toEqual([["/api/name", "Cleo"]]);
});

test("leaving before the page wakes up sends the name", async ({ page }) => {
  await listen(page);
  await asleep(page);
  await nameBox(page).fill("Ana Lopez");
  // Not waiting for the profile to load: its scripts are held back too.
  await page.getByRole("link", { name: "Back to your profile" }).click({ noWaitAfter: true });
  await page.waitForURL(/\/profile/, { waitUntil: "commit" });
  expect(await sent(page)).toEqual([["/api/name", "Ana Lopez"]]);
});

test("closing it untouched, or once it's saved, sends nothing", async ({ page }) => {
  await listen(page);
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  expect(await sent(page)).toEqual([]);
  await nameBox(page).fill("Ana Lopez");
  await nameBox(page).blur();
  await expect(page.getByText("Name saved")).toBeVisible();
  await page.goto(`/groceries?${DS}`);
  expect(await sent(page)).toEqual([]);
});

test("what's sent is saved, and only from this site", async ({ request, baseURL }) => {
  const post = (data: string, site: string) => request.post(`${baseURL}/api/name`, { data, headers: { "sec-fetch-site": site, "content-type": "text/plain" } });
  for (const site of ["cross-site", "same-site", "none"]) expect((await post("Mallory", site)).status()).toBe(403);
  expect(kept()).toBe("Ana");
  expect((await post("  ", "same-origin")).status()).toBe(400);
  expect(kept()).toBe("Ana");
  expect((await post(" Ana  Lopez ", "same-origin")).status()).toBe(204);
  expect(kept()).toBe("Ana Lopez");
});
