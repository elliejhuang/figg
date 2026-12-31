/** Ellie, 2026-12-30: "The card on main page should go to the 'voice mode' page on tap. If it's alr expanded", "Change amts should go somewhere more intuitive also make ingredients and steps full width". */
import { expect, test, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery as sql, watchErrors } from "./helpers";

const SHOTS = process.env.SHOTS;
test.beforeEach(() => reseed());
test.afterAll(() => reseed());

async function openCard(page: Page) {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const card = page.locator(`[data-meal-card="${sql("select id from plan_meals where plan_key = 'wed-dinner'")}"]`);
  const toggle = card.locator("[data-meal-toggle]");
  await expect(async () => {
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
  await page.waitForTimeout(450);
  expect(new URL(page.url()).pathname, "the first tap only opens it").toBe("/");
  return { card, toggle };
}
const current = (page: Page, name: string) => expect(page.getByRole("button", { name: `Show ${name} page` })).toHaveAttribute("aria-current", "true");
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test("R17-1 a tap on an open card goes to the cooking screen, and closing it comes back to the card", async ({ page }) => {
  const errors = watchErrors(page);
  const { card, toggle } = await openCard(page);
  await card.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 60));
  await shot(page, "card-open");
  await toggle.click();
  await page.waitForURL(/\/cook\/\d+\?page=ingredients/);
  await current(page, "Ingredients");
  await expect(page.getByRole("button", { name: "Start listening" }), "it doesn't listen by itself").toBeVisible();
  await page.getByRole("link", { name: "Close voice mode" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // It works a second time, and from the words lower down.
  await expect(page.locator("[data-card-reveal]")).toHaveCount(0);
  await card.getByText("Chicken breast").first().click();
  await page.waitForURL(/\/cook\/\d+/);
  expect(errors).toEqual([]);
});

test("R17-2 the switch only switches, and from Steps cooking opens on the steps", async ({ page }) => {
  const { card } = await openCard(page);
  await card.getByRole("tab", { name: "Steps" }).click();
  await page.waitForTimeout(500);
  expect(new URL(page.url()).pathname).toBe("/");
  await card.getByRole("tabpanel").click({ position: { x: 100, y: 30 } });
  await page.waitForURL(/\/cook\/\d+\?page=steps/);
  await current(page, "Steps");
});

test("R17-3 Show less closes the card, and its name stays on the screen", async ({ page }) => {
  const { card, toggle } = await openCard(page);
  const close = card.getByRole("button", { name: "Show less" });
  await close.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().top - 100));
  await close.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.waitForTimeout(900);
  expect(new URL(page.url()).pathname).toBe("/");
  await expect(card.locator("[data-meal-title]")).toBeInViewport({ ratio: 1 });
  await expect(close, "gone from a closed card").toHaveCount(0);
});

for (const width of [320, 390])
  test(`R17-4 at ${width}px the switch fills the card, and the amounts sit over the ingredients`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    const { card, toggle } = await openCard(page);
    const [face, tabs] = [(await card.boundingBox())!, card.getByRole("tablist")];
    // Open or closed, it fills the row. Since Dec 30 the fig that starts cooking is in the card's bottom right corner.
    const closed = page.locator("[data-meal-card]").filter({ has: page.locator('[data-meal-toggle][aria-expanded="false"]') }).first();
    expect((await closed.getByRole("tablist").boundingBox())!.width).toBeCloseTo((await closed.boundingBox())!.width - 40, 0);
    const fig = (await card.getByRole("link", { name: "Start cooking" }).boundingBox())!;
    const open = (await tabs.boundingBox())!;
    expect(open.x - face.x).toBeCloseTo(20, 0);
    expect(open.width).toBeCloseTo(face.width - 40, 0);
    expect(fig.y).toBeGreaterThan(open.y + open.height);
    expect(face.x + face.width - (fig.x + fig.width)).toBeLessThanOrEqual(20);
    expect(face.y + face.height - (fig.y + fig.height)).toBeLessThanOrEqual(20);
    const [a, b] = await Promise.all(["Ingredients", "Steps"].map((name) => tabs.getByRole("tab", { name }).boundingBox()));
    expect(a!.width).toBeCloseTo(b!.width, 0);
    await card.getByRole("tab", { name: "Steps" }).click();
    await page.waitForTimeout(400);
    await shot(page, `card-steps-${width}`);
    await card.getByRole("tab", { name: "Ingredients" }).click();
    await toggle.click();
    await page.waitForURL(/\/cook\//);
    const sizes = page.getByRole("group", { name: "Servings to make" });
    const list = page.getByRole("region", { name: "Ingredients" });
    const box = (await sizes.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual((await list.boundingBox())!.y + 1);
    const was = Number((await sizes.getByText(/^For/).textContent())!.match(/[\d.]+/)![0]);
    await shot(page, `cooking-${width}`);
    await sizes.getByRole("button", { name: "2 servings" }).click();
    await expect(sizes.getByText(/^For/)).toHaveText(`For ${was * 2} servings`);
    await expect(list).toContainText("600 g Chicken breast");
    await shot(page, `cooking-double-${width}`);
  });
