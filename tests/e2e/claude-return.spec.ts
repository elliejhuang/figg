/**
 * Copy for Claude, leave, come back, paste (Ellie, Dec 27: "make the paste into Claude flow easier, can u detect when u
 * copy the Claude prompt and then leave the app?"). Dec 28: a paste box opens under the button once it's copied, and coming
 * back brings up "a purple bottom sheet that says like paste here".
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());
const SHOTS = process.env.CLAUDE_SHOTS;
const shot = (page: Page, name: string) => SHOTS && page.addStyleTag({ content: "nextjs-portal{display:none}" }).then(() => page.waitForTimeout(500)).then(() => page.screenshot({ path: `${SHOTS}/${name}.png` }));

const macros = { calories: 480, protein_g: 38, carbs_g: 40, fat_g: 15, fiber_g: 9 };
const DINNERS = ["Lemon chicken orzo", "Miso salmon bowl", "Turkey chili", "Tofu peanut noodles", "Sheet-pan sausage and peppers", "Shrimp tacos", "Roast chicken and squash"];
const LUNCHES = ["Chickpea crunch salad", "Leftover orzo", "Salmon rice bowl", "Chili baked potato", "Noodle salad", "Sausage grain bowl", "Shrimp salad"];
const meals = DINNERS.flatMap((title, i) =>
  (["breakfast", "lunch", "dinner"] as const).map((period) => ({
    id: `d${i}-${period}`, date: `2026-12-${21 + i}`, period, title: period === "dinner" ? title : period === "lunch" ? LUNCHES[i] : "Yogurt with berries",
    servings: 1, minutes: 20, ingredients: ["150 g something"], steps: ["Cook."], macros,
  })),
);
const REPLY = "A cozy week.\n```json\n" + JSON.stringify({ format: "recipe-box/week@1", week_of: "2026-12-21", targets: { calories: 1440 }, notes: "Cozy dinners, and lunches that use them up.", meals, groceries: [{ aisle: "Produce", item: "lemons", amount: "3" }] }) + "\n```";

/** A clipboard that works like the phone's: what was copied last, or a refusal. */
async function open(page: Page, path = `/plan/import?${DS}`) {
  await pinClock(page);
  await page.addInitScript(() => {
    const w = window as any;
    w.__clip = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (t: string) => void (w.__clip = t),
        readText: async () => {
          w.__active = navigator.userActivation.isActive;
          if (w.__clip === null) throw new DOMException("no", "NotAllowedError");
          return w.__clip;
        },
      },
    });
  });
  await page.goto(path);
}
const copy = async (page: Page) => {
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect(page.getByRole("link", { name: "Open Claude" })).toBeVisible();
};
/** Goes to another app; `clip` is what gets copied there. */
async function away(page: Page, clip?: string | null) {
  await page.evaluate((clip) => {
    const see = (v: string) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    see("hidden");
    if (clip !== undefined) (window as any).__clip = clip;
    see("visible");
  }, clip);
}
const card = (page: Page) => page.getByRole("dialog", { name: "Paste Claude's reply" });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Next week from Claude" });
const weeks = () => sandboxQuery("select count(*) from plan_weeks");

test("copy, leave, come back: Paste, then Add to plan, and the week is in", async ({ page }) => {
  await open(page);
  await copy(page);
  await expect(page.getByRole("link", { name: "Open Claude" })).toHaveAttribute("href", "https://claude.ai/new");
  await page.getByRole("textbox", { name: "Claude's reply" }).scrollIntoViewIfNeeded();
  await shot(page, "1-copied");
  await expect(card(page), "not before leaving").toHaveCount(0);
  await away(page, REPLY);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toHaveCSS("background-color", "rgb(93, 59, 102)");
  await shot(page, "2-back");
  await card(page).getByRole("button", { name: "Paste Claude's whole reply here" }).click();
  expect(await page.evaluate(() => (window as any).__active), "read inside the tap").toBe(true);
  const add = sheet(page).getByRole("button", { name: "Add to plan" });
  await expect(add, "in sight without scrolling, however long the week").toBeInViewport({ ratio: 1 });
  await expect(sheet(page).getByRole("textbox")).toHaveCount(0);
  await shot(page, "3-pasted");
  await add.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(sheet(page)).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
  expect(weeks()).toBe("2");
});

test("loading the page again isn't leaving", async ({ page }) => {
  await open(page);
  await copy(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await page.waitForTimeout(500);
  await expect(card(page)).toHaveCount(0);
});

test("her own message in the paste box says where it goes, and the sheet still comes", async ({ page }) => {
  await open(page);
  await copy(page);
  await page.getByRole("textbox", { name: "Claude's reply" }).fill(await page.evaluate(() => (window as any).__clip));
  await expect(page.getByText("That's your message to Claude. Paste it into Claude, then paste the reply here.")).toBeVisible();
  await away(page, REPLY);
  await expect(card(page)).toBeVisible();
});

test("leaving without copying brings up nothing", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await away(page, REPLY);
  await expect(card(page)).toHaveCount(0);
});

test("if iOS closed Figg meanwhile, Plan offers it too, and shows the new week once added", async ({ page }) => {
  await open(page);
  await copy(page);
  await away(page);
  await page.goto(`/?${DS}`);
  await expect(card(page)).toBeVisible();
  await shot(page, "4-on-plan");
  await page.evaluate((r) => void ((window as any).__clip = r), REPLY);
  await card(page).getByRole("button", { name: "Paste Claude's whole reply here" }).click();
  await sheet(page).getByRole("button", { name: "Add to plan" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByText("Lemon chicken orzo").first()).toBeVisible();
  await page.goto(`/?view=recipes&${DS}`);
  await expect(card(page)).toHaveCount(0);
});

test("coming back too early says to copy the reply, and doesn't open anything", async ({ page }) => {
  await open(page);
  await copy(page);
  await away(page);
  await card(page).getByRole("button", { name: "Paste Claude's whole reply here" }).click();
  await expect(card(page)).toContainText("Copy Claude's reply first");
  await expect(sheet(page)).toHaveCount(0);
  await away(page, REPLY);
  await expect(card(page)).not.toContainText("first");
  await card(page).getByRole("button", { name: "Paste Claude's whole reply here" }).click();
  await expect(sheet(page)).toBeVisible();
});

test("the wrong thing on the clipboard says so, and a refused clipboard leaves a box to paste into", async ({ page }) => {
  await open(page);
  await copy(page);
  await away(page, "see you at 7");
  await card(page).getByRole("button", { name: "Paste Claude's whole reply here" }).click();
  await expect(card(page)).toContainText("Copy Claude's whole reply");
  await expect(sheet(page)).toHaveCount(0);
  await away(page, null);
  await card(page).getByRole("button", { name: "Paste Claude's whole reply here" }).click();
  const box = card(page).getByRole("textbox", { name: "Claude's reply" });
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await shot(page, "5-box");
  await box.fill("see you at 7");
  await expect(card(page)).toContainText("Copy Claude's whole reply");
  await box.fill(REPLY);
  await expect(sheet(page).getByRole("button", { name: "Add to plan" })).toBeInViewport({ ratio: 1 });
});

test("the box on the purple sheet looks the same as the one on the page", async ({ page }) => {
  await open(page);
  await copy(page);
  const look = (l: Locator) => l.evaluate((e) => {
    const s = getComputedStyle(e);
    const words = e instanceof HTMLTextAreaElement ? e.placeholder : e.textContent;
    const ink = e instanceof HTMLTextAreaElement ? getComputedStyle(e, "::placeholder").color : s.color;
    return { words, ink, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, bg: s.backgroundColor, r: s.borderRadius, font: s.fontFamily, size: s.fontSize, line: s.lineHeight, weight: s.fontWeight, pad: s.padding };
  });
  const white = await look(page.getByRole("textbox", { name: "Claude's reply" }));
  await away(page, null);
  const button = card(page).getByRole("button", { name: "Paste Claude's whole reply here" });
  expect(await look(button)).toEqual(white);
  await button.click();
  expect(await look(card(page).getByRole("textbox"))).toEqual(white);
});

test("the box has no toggle, and is still there after the page loads again", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await expect(page.getByRole("button", { name: /paste/i })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Claude's reply" })).toHaveCount(0);
  await copy(page);
  await expect(page.getByRole("button", { name: /paste/i })).toHaveCount(0);
  await page.reload();
  const box = page.getByRole("textbox", { name: "Claude's reply" });
  await expect(box).toBeVisible();
  await box.fill(REPLY);
  await page.getByRole("button", { name: "Add to plan" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await expect(box, "the week is in").toHaveCount(0);
});

test("day totals in the sheet use Figg's own numbers for a saved recipe", async ({ page }) => {
  const title = sandboxQuery("select r.title from recipes r join plan_meals m on m.recipe_id = r.id where m.plan_key = 'wed-dinner' limit 1");
  sandboxQuery("update recipes set calories = 777 where id = (select recipe_id from plan_meals where plan_key = 'wed-dinner' limit 1)");
  await open(page);
  await copy(page);
  await away(page, "```json\n" + JSON.stringify({ format: "recipe-box/week@1", week_of: "2026-12-21", meals: [{ ...meals[2], title }], groceries: [] }) + "\n```");
  await card(page).getByRole("button", { name: "Paste Claude's whole reply here" }).click();
  await expect(sheet(page)).toContainText("777 kcal");
});

test("closing it waits for the next time she's away, not the next page", async ({ page }) => {
  await open(page);
  await copy(page);
  await away(page);
  await card(page).getByRole("button", { name: "Close" }).click();
  await expect(card(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Back to meal plan" }).click();
  await expect(page.getByRole("tab", { name: /^Make/ })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await away(page);
  await expect(card(page)).toBeVisible();
});

test("copying opens a paste box under the button; once it's used, the sheet doesn't ask", async ({ page }) => {
  await open(page);
  const box = page.getByRole("textbox", { name: "Claude's reply" });
  await expect(box).toHaveCount(0);
  await copy(page);
  await expect(box).toBeVisible();
  const [b, c] = [(await box.boundingBox())!, (await page.getByRole("button", { name: "Copy for Claude" }).boundingBox())!];
  expect(b.y).toBeGreaterThan(c.y + c.height);
  await box.fill(REPLY);
  await expect(page.getByRole("button", { name: "Add to plan" })).toBeInViewport({ ratio: 1 });
  await shot(page, "6-by-hand");
  await away(page);
  await expect(card(page)).toHaveCount(0);
});
