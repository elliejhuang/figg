/** Ellie, Dec 28: "I like this idea that u customize a figg as ur pfp instead of a real photo", in "diff colored figgs". */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, watchErrors } from "./helpers";
import { FIG_COLOR } from "../../src/lib/app-icon";
import { FIG_PARTS } from "../../src/lib/profile-fig";

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  reseed();
  await pinClock(page);
});

const avatar = (page: Page) => page.locator("[data-profile-photo]");
const pick = (page: Page, part: string, name: string) => page.getByRole("radiogroup", { name: part }).getByRole("radio", { name });
const wears = (page: Page, where: string, color: string) => expect(page.locator(`${where} [data-fig="face"] [fill="${color}"]`).first()).toBeAttached();

test("with no photo she's Figg, and each colour picked shows at once, everywhere, and stays", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/account?${DS}`);
  for (const c of [FIG_COLOR.skin, FIG_COLOR.flesh, FIG_COLOR.ground]) await wears(page, "[data-profile-photo]", c);
  await pick(page, "Skin", "Green").click();
  await pick(page, "Inside", "Pink").click();
  await pick(page, "Background", "Sky").click();
  const mine = [FIG_PARTS.skin.green, FIG_PARTS.inside.pink, FIG_PARTS.background.sky];
  for (const c of mine) await wears(page, "[data-profile-photo]", c);
  await page.reload();
  await expect(pick(page, "Skin", "Green")).toBeChecked();
  await page.getByRole("link", { name: "Back to your profile" }).click();
  for (const c of mine) await wears(page, "[data-profile-card]", c);
  await page.goto(`/?${DS}`);
  for (const c of mine) await wears(page, 'a[aria-label="Your profile"]', c);
  expect(errors).toEqual([]);
});

test("the fig takes a photo's place and the photo can come back; a new photo shows straight away", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  const photo = async () => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /Change photo|Choose another/ }).last().click();
    await (await chooser).setFiles({ name: "me.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#dde8d0"/></svg>') });
    await page.getByRole("button", { name: "Save photo" }).click();
  };
  await photo();
  await expect(avatar(page).locator("img")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Skin" }).locator('[aria-checked="true"]')).toHaveCount(0);
  await pick(page, "Skin", "Blue").click();
  await expect(avatar(page).locator("img")).toHaveCount(0);
  await page.reload();
  await wears(page, "[data-profile-photo]", FIG_PARTS.skin.blue);
  await page.getByRole("button", { name: "Use my photo" }).click();
  await expect(avatar(page).locator("img")).toBeVisible();
  await pick(page, "Skin", "Green").click();
  await page.getByRole("button", { name: "Change photo" }).click();
  await photo();
  await expect(avatar(page).locator("img")).toBeVisible();
  await expect(page.getByRole("button", { name: "Use my photo" })).toHaveCount(0);
});

test("the whole profile card opens Edit profile, and nothing on the page is wider than a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/profile?${DS}`);
  const card = (await page.locator("[data-profile-card]").boundingBox())!;
  await page.mouse.click(card.x + 40, card.y + card.height - 12);
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("radiogroup", { name: "Skin" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
