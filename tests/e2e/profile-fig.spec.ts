/**
 * Ellie, Dec 28: "I like this idea that u customize a figg as ur pfp instead of a real photo", then "Get rid of the
 * option to add a photo ... we'll just all have Figg things", and a page colour that can be changed "on top of changing
 * the background color of the Figg specifically". The layout is the one she picked in Paper (J1).
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, openFig, pinClock, reseed, sandboxQuery as sql, watchErrors } from "./helpers";
import { FIG_COLOR } from "../../src/lib/app-icon";
import { FIG_PARTS } from "../../src/lib/profile-fig";

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => {
  reseed();
  await pinClock(page);
});

const pick = (page: Page, part: string, name: string) => page.getByRole("radiogroup", { name: part }).getByRole("radio", { name });
const wears = (page: Page, where: string, color: string) => expect(page.locator(`${where} [data-fig="face"] [fill="${color}"]`).first()).toBeAttached();
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const pageIs = (page: Page, color: string) => expect(page.locator("[data-page-color]")).toHaveCSS("background-color", rgb(color));
const { background } = FIG_PARTS;
/** Where something is. The page can swap its top for a fresh copy as it settles, and one that's been taken away has no box, so ask again. */
async function place(at: Locator) {
  let box = await at.boundingBox();
  await expect.poll(async () => (box = await at.boundingBox())).not.toBeNull();
  return box!;
}

test("she starts as Figg, and each colour picked shows at once, everywhere, and stays", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/account?${DS}`);
  for (const c of [FIG_COLOR.skin, FIG_COLOR.flesh, FIG_COLOR.ground]) await wears(page, "[data-profile-photo]", c);
  await openFig(page);
  await pick(page, "Skin", "Green").click();
  await pick(page, "Inside", "Pink").click();
  await pick(page, "Background", "Sky").click();
  const mine = [FIG_PARTS.skin.green, FIG_PARTS.inside.pink, background.sky];
  for (const c of mine) await wears(page, "[data-profile-photo]", c);
  await page.reload();
  await openFig(page);
  await expect(pick(page, "Skin", "Green")).toBeChecked();
  await page.getByRole("link", { name: "Back to your profile" }).click();
  for (const c of mine) await wears(page, "[data-profile-card]", c);
  await page.goto(`/?${DS}`);
  for (const c of mine) await wears(page, 'a[aria-label="Your profile"]', c);
  expect(errors).toEqual([]);
});

test("the page is the fig's background until another colour is picked, and Match my fig goes back", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await pageIs(page, background.rose);
  await openFig(page);
  const match = page.getByRole("button", { name: "Match my fig" });
  await expect(match).toHaveCount(0);
  await pick(page, "Background", "Honey").click();
  await pageIs(page, background.honey);
  await expect(pick(page, "Page color", "Honey")).toBeChecked();

  await pick(page, "Page color", "Lilac").click();
  await pageIs(page, background.lilac);
  await wears(page, "[data-profile-photo]", background.honey); // the fig keeps its own
  await pick(page, "Background", "Sage").click();
  await pageIs(page, background.lilac);
  await page.reload();
  await pageIs(page, background.lilac);
  await page.getByRole("link", { name: "Back to your profile" }).click();
  await expect(page).toHaveURL(/\/profile/);
  await pageIs(page, background.lilac);

  await page.getByRole("link", { name: "Edit profile" }).click();
  await openFig(page);
  await match.click();
  await pageIs(page, background.sage);
  await expect(match).toHaveCount(0);
  await expect(pick(page, "Page color", "Sage")).toBeFocused(); // the button has gone, so focus isn't lost with it
  await pick(page, "Background", "Peach").click();
  await pageIs(page, background.peach);
});

test("Your fig starts closed with About me in reach, and opens and closes in place", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("recipe-box:profile-plate@1", "petals"));
  await page.goto(`/account?${DS}`);
  const fig = page.getByRole("button", { name: /^Your fig/ });
  const sets = page.getByRole("radiogroup", { name: /^(Skin|Inside|Background|Plate|Page color)$/ });
  await expect(fig).toHaveAttribute("aria-expanded", "false");
  await expect(sets).toHaveCount(0);
  const goals = page.getByRole("group", { name: "Goals" });
  await expect(goals).toBeInViewport();
  const top = async () => (await goals.boundingBox())!.y;
  const closed = await top();

  await openFig(page);
  await expect(sets).toHaveCount(5);
  await expect(pick(page, "Plate", "Petals")).toBeInViewport({ ratio: 1 }); // the last of ten, so its row starts scrolled to it
  await expect.poll(top).toBeGreaterThan(closed + 300);
  await fig.click();
  await expect(sets).toHaveCount(0);
  await expect.poll(top).toBe(closed);
});

test("there's no photo to add anywhere, and one saved before is neither shown nor thrown away", async ({ page }) => {
  const old = "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=";
  await page.addInitScript((src) => {
    localStorage.setItem("recipe-box:profile-photo@1", src);
    localStorage.setItem("recipe-box:profile-fig@1", JSON.stringify({ skin: "blue", inside: "orange", background: "sky", on: false }));
  }, old);
  for (const path of ["/account", "/profile", "/plan/import", "/"]) {
    await page.goto(`${path}?${DS}`);
    await wears(page, path === "/" || path === "/plan/import" ? "main" : "[data-profile-photo]", FIG_PARTS.skin.blue);
    if (path === "/account") await openFig(page);
    await expect(page.getByRole("button", { name: /Change photo|Use my photo/ })).toHaveCount(0);
    await expect(page.locator(`img[src="${old}"]`)).toHaveCount(0);
    // The picture is only to look at.
    await expect(page.locator(":is(a, button, [role=button]):has([data-profile-photo])")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("recipe-box:profile-photo@1"))).toBe(old);
  }
});

test("the picture sits half on the colour and half on the white, in the same place on both pages", async ({ page }) => {
  sql("update people set name = 'Ana' where id = 1");
  sql("update plan_meals set status = 'done' where plan_key = 'mon-snack'");
  const spots = [];
  for (const path of ["/profile", "/account"]) {
    await page.goto(`${path}?${DS}`);
    const photo = await place(page.locator("[data-profile-photo]"));
    const white = await place(page.locator("[data-profile-sheet]"));
    expect(Math.abs(photo.y + photo.height / 2 - white.y)).toBeLessThanOrEqual(1);
    expect(Math.round(photo.width)).toBe(164);
    // The colour runs to the top and both sides of the screen.
    const color = await place(page.locator("[data-page-color]"));
    expect([color.x, color.y, color.width]).toEqual([0, 0, 390]);
    spots.push([photo.x, photo.y].map(Math.round));
  }
  expect(spots[0]).toEqual(spots[1]);
  await page.goto(`/profile?${DS}`);
  const edit = await place(page.getByRole("link", { name: "Edit profile" }));
  const name = await place(page.getByRole("heading", { level: 1 }));
  const white = await place(page.locator("[data-profile-sheet]"));
  expect(edit.height).toBeGreaterThanOrEqual(44);
  // Ellie, Dec 28: "let's go with the wide edit button", on the white beside the fig, in line with the name.
  expect(edit.y).toBeGreaterThanOrEqual(white.y);
  expect(edit.y + edit.height).toBeLessThanOrEqual(white.y + white.height);
  expect(Math.round(edit.x)).toBe(Math.round(name.x));
  expect(Math.round(edit.x + edit.width)).toBe(370);
  const count = await place(page.getByText("1 meal", { exact: true }));
  for (const b of [name, count]) expect(b.y + b.height).toBeLessThan(white.y); // who she is stays on the colour
  const month = await place(page.getByRole("heading", { level: 2 }).first());
  const photo = await place(page.locator("[data-profile-photo]"));
  expect(month.y).toBeGreaterThan(photo.y + photo.height); // the month belongs to the meals
});

test("nothing on either page is wider than a small phone", async ({ page }) => {
  sql("update people set name = 'Alexandria Montgomery' where id = 1");
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/profile", "/account"]) {
    await page.goto(`${path}?${DS}`);
    await expect(page.locator("[data-profile-photo]")).toBeVisible();
    if (path === "/account") await openFig(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("each inside colour has its own seeds, so it's clear what it colours", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  await openFig(page);
  const insides = page.getByRole("radiogroup", { name: "Inside" }).getByRole("radio");
  await expect(insides).toHaveCount(Object.keys(FIG_PARTS.inside).length);
  for (const [i, color] of Object.values(FIG_PARTS.inside).entries()) {
    await expect(insides.nth(i).locator(`[data-fig="inside"] rect[fill="${color}"]`)).toBeVisible();
    await expect(insides.nth(i).locator("ellipse")).toHaveCount(11);
  }
  // Only the insides: a background is a plain colour.
  await expect(page.getByRole("radiogroup", { name: "Background" }).locator("ellipse")).toHaveCount(0);
});

test("a long name goes onto two lines on Edit profile, all of it in view, and is still one name", async ({ page }) => {
  test.skip(process.env.ACCOUNTS === "on", "for a server with accounts off");
  sql("update people set name = 'Ana' where id = 1");
  await page.goto(`/account?${DS}`);
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  const size = () => name.evaluate((el) => ({ shown: el.clientHeight, needed: el.scrollHeight }));
  await expect(name).toHaveValue("Ana");
  const { shown: line } = await size();
  await name.fill("Alexandria Montgomery");
  await expect.poll(size).toEqual({ shown: 2 * line, needed: 2 * line });
  // Return finishes it instead of starting a line, and a pasted line break is a space.
  await name.press("Enter");
  await expect(name).not.toBeFocused();
  await expect(name).toHaveValue("Alexandria Montgomery");
  await expect.poll(() => sql("select name from people where id = 1")).toBe("Alexandria Montgomery");
  await name.fill("Ana\nLopez");
  await expect(name).toHaveValue("Ana Lopez");
});

test("goals and food are under About me, and the foods are boxes that grow with what's typed", async ({ page }) => {
  await page.goto(`/account?${DS}`);
  const about = page.getByRole("region", { name: "About me" });
  await expect(about.getByText("Claude uses this to plan your week. Kept on this phone.")).toBeVisible();
  await expect(about.getByRole("group", { name: "Goals" })).toBeVisible();
  for (const label of ["Food I like", "Food I avoid"]) {
    const box = about.getByRole("textbox", { name: label });
    await expect(box).toHaveCSS("background-color", "rgb(245, 245, 247)");
    const before = (await box.boundingBox())!;
    expect(before.height).toBeGreaterThanOrEqual(80);
    expect(before.width).toBe(350);
    await box.fill("Salmon, squash, anything with feta. ".repeat(6));
    await expect.poll(async () => (await box.boundingBox())!.height).toBeGreaterThan(before.height);
  }
});

test("Plan next week has the same food boxes, and what's typed in one is there on Edit profile", async ({ page }) => {
  await page.goto(`/plan/import?${DS}`);
  await page.getByRole("button", { name: "About me", exact: true }).click();
  const about = page.locator("[data-about]");
  for (const [label, hint] of [["Food I like", "Meals, flavors, ingredients"], ["Food I avoid", "Allergies, or things you just don’t like"]]) {
    const box = about.getByRole("textbox", { name: label });
    await expect(box).toHaveCSS("background-color", "rgb(245, 245, 247)");
    await expect(box).toHaveAttribute("placeholder", hint);
    const before = await place(box);
    expect(before.height).toBeGreaterThanOrEqual(80);
    // As wide as the card, less its 20px sides.
    expect(before.width).toBe(310);
    await box.fill(`${label}: ${"salmon, squash, feta. ".repeat(8)}`.trim());
    await expect.poll(async () => (await place(box)).height).toBeGreaterThan(before.height);
  }
  // Nothing in the card sits on the line above Recipe history.
  const [avoid, history] = [await place(about.getByRole("textbox", { name: "Food I avoid" })), await place(about.getByRole("button", { name: /^Recipe history/ }))];
  expect(history.y - (avoid.y + avoid.height)).toBeGreaterThanOrEqual(16);
  await page.waitForTimeout(1200); // saves a moment after the last key
  await page.goto(`/account?${DS}`);
  await expect(page.getByRole("textbox", { name: "Food I avoid" })).toHaveValue(/^Food I avoid: salmon/);
});
