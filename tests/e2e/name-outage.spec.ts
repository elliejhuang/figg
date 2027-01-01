/**
 * Edit profile's "That didn't go through", with the network really cut and the offline helper in charge, as on a phone. The
 * other tests of it pretend the outage, with the helper off.
 */
import { expect, test } from "@playwright/test";
import { DS, pinClock, profileReady, reseed, sandboxQuery as sql } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "allow" });
test.skip(process.env.ACCOUNTS === "on", "for a server with accounts off");

test("a name that can't be saved says so with the wifi off, and saves once it's back", async ({ page, context }) => {
  reseed();
  sql("update people set name = 'Ana' where id = 1");
  const kept = () => sql("select name from people where id = 1");
  await pinClock(page);
  await page.goto(`/account?${DS}`);
  await profileReady(page);
  const inCharge = await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10_000 }).then(() => true, () => false);
  test.skip(!inCharge, "the helper is only in a built app");
  const box = page.getByRole("textbox", { name: "Name", exact: true });
  const warning = page.getByRole("main").getByRole("alert");

  await context.setOffline(true);
  await box.fill("Ana Lopez");
  await box.blur();
  await expect(warning).toContainText("That didn’t go through");
  await expect(box).toHaveValue("Ana Lopez");
  expect(kept()).toBe("Ana");

  await context.setOffline(false);
  await box.focus();
  await box.blur();
  await expect(page.getByText("Name saved")).toBeVisible();
  await expect(warning).toHaveCount(0);
  expect(kept()).toBe("Ana Lopez");
});
