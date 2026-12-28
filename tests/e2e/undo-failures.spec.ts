/**
 * Dec 28: what the separate check of PR #60 found. One save that fails doesn't cost anything else its Undo, whatever
 * Undo can't put back can be tried again, and "cancel the timer" stops the alert going off, never the timer still running.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const id = () => sql("select id from recipes where title like 'Lemon herb%'");
const rows = () => sql(`select string_agg(raw, ';' order by position, id) from ingredients where recipe_id = ${id()}`);
const method = () => sql(`select replace(method, chr(10), '|') from recipes where id = ${id()}`);
const groceries = () => sql("select string_agg(name || checked::text, ';' order by position, name) from grocery_items");
const names = (d: Locator) => d.getByRole("textbox", { name: "Ingredient" });
const step = (d: Locator) => d.getByRole("textbox", { name: "Step", exact: true });

async function sheet(page: Page) {
  sql(`update recipes set meal_periods = '{}' where id <> ${id()}`);
  await pinClock(page);
  await page.goto(`/?view=recipes&${DS}`);
  const picked = page.locator('[role="option"][aria-selected="true"]');
  await picked.waitFor();
  if (!(await picked.getAttribute("aria-label"))?.includes("Lemon")) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(700);
  await picked.click();
  const d = page.getByRole("dialog");
  await expect(names(d).first()).toBeVisible();
  await page.waitForTimeout(600);
  return d;
}
const clear = async (l: Locator) => {
  await l.fill("");
  await l.blur();
};
/** Makes the saves numbered in `which` fail, counting from now. */
async function failSaves(page: Page, ...which: number[]) {
  let n = 0;
  await page.unrouteAll();
  await page.route("**/*", (r) => {
    if (r.request().method() !== "POST" || !r.request().headers()["next-action"]) return r.fallback();
    return which.includes(++n) ? r.fulfill({ status: 500, body: "no" }) : r.fallback();
  });
}
const undo = (d: Locator | Page) => d.getByRole("button", { name: "Undo" });
const again = (d: Locator | Page) => d.getByRole("button", { name: "Try again" });

test("a removal that fails comes back, and the one before it keeps its Undo", async ({ page }) => {
  const d = await sheet(page);
  const before = rows();
  const count = await names(d).count();
  await failSaves(page, 2);
  await clear(names(d).nth(1));
  await expect(names(d)).toHaveCount(count - 1);
  await clear(names(d).nth(1));
  await expect(d.getByRole("status")).toContainText("Didn’t save. Removed");
  await expect(names(d)).toHaveCount(count - 1);
  await undo(d).click();
  await expect(names(d)).toHaveCount(count);
  await expect.poll(rows).toBe(before);
});

test("a removal that fails on its own offers no Undo, and nothing is doubled", async ({ page }) => {
  const d = await sheet(page);
  const before = rows();
  const count = await names(d).count();
  await failSaves(page, 1);
  await clear(names(d).nth(1));
  await expect(d.getByRole("status")).toContainText("Couldn’t save that. Try again.");
  await expect(undo(d)).toHaveCount(0);
  await expect(names(d)).toHaveCount(count);
  expect(rows()).toBe(before);
});

test("Undo carries on past one that won't come back, and that one can be tried again", async ({ page }) => {
  const d = await sheet(page);
  const before = rows();
  const count = await names(d).count();
  for (let i = 1; i <= 3; i++) {
    await clear(names(d).nth(1));
    await expect.poll(() => rows().split(";").length).toBe(before.split(";").length - i);
  }
  await failSaves(page, 1);
  await undo(d).click();
  await expect(d.getByRole("status")).toContainText("Couldn’t put back");
  await expect(names(d)).toHaveCount(count - 1);
  await again(d).click();
  await expect(names(d)).toHaveCount(count);
  await expect.poll(rows).toBe(before);
});

test("steps: a removal that fails comes back without costing the one before it its Undo", async ({ page }) => {
  const d = await sheet(page);
  await d.getByRole("tab", { name: "Steps" }).click();
  await expect(step(d)).toHaveCount(4);
  const before = method();
  await failSaves(page, 2);
  await clear(step(d).nth(1));
  await expect.poll(() => method().split("|").length).toBe(3);
  await clear(step(d).nth(1));
  await expect(d.getByRole("status")).toContainText("Didn’t save. Removed a step");
  await expect(step(d)).toHaveCount(3);
  await undo(d).click();
  await expect(step(d)).toHaveCount(4);
  await expect.poll(method).toBe(before);
});

test("steps: the first save fails and the next works: Undo still brings back both", async ({ page }) => {
  const d = await sheet(page);
  await d.getByRole("tab", { name: "Steps" }).click();
  await expect(step(d)).toHaveCount(4);
  const before = method();
  let n = 0;
  await page.route("**/*", async (r) => {
    if (r.request().method() !== "POST" || !r.request().headers()["next-action"]) return r.fallback();
    if (++n > 1) return r.fallback();
    await new Promise((done) => setTimeout(done, 1200)); // slow enough for the next removal to come first
    return r.fulfill({ status: 500, body: "no" });
  });
  await clear(step(d).nth(1));
  await expect(step(d)).toHaveCount(3);
  await clear(step(d).nth(1));
  await expect(step(d)).toHaveCount(2);
  await expect.poll(() => method().split("|").length).toBe(2);
  await expect(d.getByRole("status")).toContainText("Removed 2 steps");
  await undo(d).click();
  await expect(step(d)).toHaveCount(4);
  await expect.poll(method).toBe(before);
});

test("steps: an Undo that fails can be tried again", async ({ page }) => {
  const d = await sheet(page);
  await d.getByRole("tab", { name: "Steps" }).click();
  const before = method();
  await clear(step(d).nth(1));
  await expect.poll(() => method().split("|").length).toBe(3);
  await failSaves(page, 1);
  await undo(d).click();
  await expect(d.getByRole("status")).toContainText("Couldn’t put back a step");
  await again(d).click();
  await expect.poll(method).toBe(before);
  await expect(step(d)).toHaveCount(4);
});

async function list(page: Page) {
  await pinClock(page);
  await page.goto(`/groceries?list=week&${DS}`);
  const boxes = page.getByRole("checkbox");
  await expect(boxes.first()).toBeVisible();
  return boxes;
}

test("groceries: Undo carries on past one that won't come back, and all return to their places", async ({ page }) => {
  const boxes = await list(page);
  const [count, before] = [await boxes.count(), groceries()];
  await page.getByRole("button", { name: "Clear" }).click();
  await expect.poll(() => sql("select count(*) from grocery_items")).toBe("0");
  await failSaves(page, 2);
  await undo(page).click();
  await expect(page.getByText(/^Couldn’t put back/)).toBeVisible();
  await expect(boxes).toHaveCount(count - 1);
  await again(page).click();
  await expect(boxes).toHaveCount(count);
  await expect.poll(groceries).toBe(before);
});

test("groceries: one that couldn't be removed shows again, and the rest keeps its Undo", async ({ page }) => {
  const boxes = await list(page);
  const [count, before] = [await boxes.count(), groceries()];
  await failSaves(page, 2);
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByText(/^Didn’t save\. Removed/)).toBeVisible();
  await expect(boxes).toHaveCount(1);
  await undo(page).click();
  await expect(boxes).toHaveCount(count);
  await expect.poll(groceries).toBe(before);
});

test("Plan: a skip that fails leaves the one before it its Undo", async ({ page }) => {
  await pinClock(page);
  await page.goto(`/?${DS}`);
  const cards = page.locator("article");
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  const skipped = () => sql("select count(*) from plan_meals where status = 'skipped'");
  await failSaves(page, 2);
  await cards.first().getByRole("button", { name: "Skip" }).press("Enter");
  await expect.poll(skipped).toBe("1");
  await cards.first().getByRole("button", { name: "Skip" }).press("Enter");
  await expect(page.getByText("Didn’t save. Skipped 1 meal")).toBeVisible();
  await expect(cards).toHaveCount(count - 1);
  await page.locator("[data-toast-undo]").click();
  await expect(cards).toHaveCount(count);
  await expect.poll(skipped).toBe("0");
});

/** Lets the saves through, holding or failing each as `plan` says, counted from now. "lost": it's saved, but the answer never arrives. */
async function saves(page: Page, plan: Record<number, { wait?: number; end?: "fail" | "lost" }>) {
  let n = 0;
  await page.unrouteAll();
  await page.route("**/*", async (r) => {
    if (r.request().method() !== "POST" || !r.request().headers()["next-action"]) return r.fallback();
    const { wait = 0, end } = plan[++n] ?? {};
    if (wait) await new Promise((done) => setTimeout(done, wait));
    if (end === "lost") await r.fetch();
    return end ? r.fulfill({ status: 500, body: "no" }) : r.fallback();
  });
}

test("something removed while a failing Undo is still working isn't lost with it", async ({ page }) => {
  const d = await sheet(page);
  const before = rows();
  const count = await names(d).count();
  await clear(names(d).nth(1));
  await expect.poll(() => rows().split(";").length).toBe(before.split(";").length - 1);
  await saves(page, { 1: { wait: 1500, end: "fail" } });
  await undo(d).click();
  await clear(names(d).nth(2));
  await expect(d.getByRole("status")).toContainText("Didn’t save. Removed 2 ingredients");
  await undo(d).click();
  await expect(names(d)).toHaveCount(count);
  await expect.poll(rows).toBe(before);
});

test("groceries: something removed while a failing Undo is still working isn't lost with it", async ({ page }) => {
  const boxes = await list(page);
  const [count, before] = [await boxes.count(), groceries()];
  const swipe = async () => {
    const b = (await page.locator("li").filter({ has: boxes }).first().boundingBox())!;
    const [x, y] = [b.x + b.width - 40, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 140, y, { steps: 8 });
    await page.mouse.up();
  };
  await swipe();
  await expect.poll(() => sql("select count(*) from grocery_items")).toBe(String(count - 1));
  await saves(page, { 1: { wait: 1500, end: "fail" } });
  await undo(page).click();
  await swipe();
  await expect(page.getByText("Didn’t save. Removed 2 items")).toBeVisible();
  await undo(page).click();
  await expect(boxes).toHaveCount(count);
  await expect.poll(groceries).toBe(before);
});

test("put back, but the answer got lost: trying again doesn't make two", async ({ page }) => {
  const d = await sheet(page);
  const before = rows();
  const count = await names(d).count();
  await clear(names(d).nth(1));
  await expect.poll(() => rows().split(";").length).toBe(before.split(";").length - 1);
  await saves(page, { 1: { end: "lost" } });
  await undo(d).click();
  await again(d).click();
  await expect(names(d)).toHaveCount(count);
  await expect(again(d)).toHaveCount(0);
  await page.waitForTimeout(800);
  expect(rows()).toBe(before);
});

test("groceries: put back, but the answer got lost: trying again doesn't make two", async ({ page }) => {
  const boxes = await list(page);
  const [count, before] = [await boxes.count(), groceries()];
  await page.getByRole("button", { name: "Clear" }).click();
  await expect.poll(() => sql("select count(*) from grocery_items")).toBe("0");
  await saves(page, { 1: { end: "lost" }, 3: { end: "lost" } });
  await undo(page).click();
  await again(page).click();
  await expect(boxes).toHaveCount(count);
  await expect(again(page)).toHaveCount(0);
  await page.waitForTimeout(800);
  expect(groceries()).toBe(before);
});

test("Undo tapped before a removal has failed: it's there once", async ({ page }) => {
  const d = await sheet(page);
  const before = rows();
  const count = await names(d).count();
  await saves(page, { 1: { wait: 1200, end: "fail" } });
  await clear(names(d).nth(1));
  await undo(d).click();
  await expect(names(d)).toHaveCount(count);
  await page.waitForTimeout(800);
  await expect(names(d)).toHaveCount(count);
  expect(rows()).toBe(before);
});

test("steps: an Undo and the edit after it both fail: the screen shows what's saved, and the step can still come back", async ({ page }) => {
  const d = await sheet(page);
  await d.getByRole("tab", { name: "Steps" }).click();
  const before = method();
  await clear(step(d).nth(1));
  await expect.poll(() => method().split("|").length).toBe(3);
  await saves(page, { 1: { wait: 1200, end: "fail" }, 2: { end: "fail" } });
  await undo(d).click();
  await expect(step(d)).toHaveCount(4);
  await step(d).nth(0).fill("Heat the oven to 230C.");
  await step(d).nth(0).blur();
  await expect(step(d)).toHaveCount(3);
  await expect(d.getByRole("status")).toContainText("a step");
  await d.getByRole("status").getByRole("button").click();
  await expect.poll(method).toBe(before);
  await expect(step(d)).toHaveCount(4);
});

for (const [what, plan] of [["and one put-back failed first", { 1: { end: "fail" } }], ["and another swap was picked meanwhile", null]] as const)
  test(`two swaps removed ${what}: Undo leaves only the first choice chosen`, async ({ page }) => {
    sql(`update ingredients set slot = 'bird' where recipe_id = ${id()} and position = 0`);
    for (const [at, raw] of [[90, "600 g butternut squash"], [91, "500 g firm tofu"]] as const)
      sql(`insert into ingredients (recipe_id, position, raw, name, slot, selected) select ${id()}, ${at}, '${raw}', '${raw.replace(/^\d+ g /, "")}', 'bird', false`);
    const birds = () => sql(`select string_agg(raw || case when selected then ' (on)' else '' end, ';' order by position) from ingredients where recipe_id = ${id()} and slot = 'bird'`);
    const d = await sheet(page);
    const before = birds();
    await d.getByRole("button", { name: /chicken/ }).first().click();
    await d.getByRole("button", { name: "Edit swaps" }).click();
    const drop = d.getByRole("list", { name: "Edit options" }).getByRole("button", { name: /^Remove/ });
    await drop.first().click();
    await expect.poll(() => birds().split(";").length).toBe(2);
    if (plan) {
      await drop.first().click();
      await expect.poll(() => birds().split(";").length).toBe(1);
      await saves(page, plan);
      await undo(d).click();
      await again(d).click();
    } else {
      // The same as tapping tofu, which the squash had stood in for.
      sql(`update ingredients set selected = (raw like '%tofu') where recipe_id = ${id()} and slot = 'bird'`);
      await undo(d).click();
    }
    await expect.poll(birds).toBe(before);
  });

/* The timer. */
const keyOf = (meal: number) => `recipe-box:cook@1:${meal}`;
const savedEnd = (page: Page, meal: number) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").timerEnd ?? null, keyOf(meal));

test("\"cancel the timer\" stops another meal's alert and leaves this meal's running timer alone", async ({ page }) => {
  await page.addInitScript(
    ([mine, other]) => {
      if (!sessionStorage.getItem("set")) {
        sessionStorage.setItem("set", "1");
        const keep = (k: string, ms: number, title: string) => localStorage.setItem(k, JSON.stringify({ at: Date.now(), step: 1, timerEnd: Date.now() + ms, title, ingredients: [] }));
        keep(mine, 10 * 60_000, "Lemon chicken");
        keep(other, -3000, "Slow roasted tomatoes");
      }
      const w = window as any;
      Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (X11; Linux x86_64) Chrome/120" });
      w.SpeechRecognition = class {
        onresult: any = null; onerror: any = null; onend: any = null;
        start() { w.__rec = this; }
        stop() { setTimeout(() => this.onend?.(), 0); }
        abort() {}
      };
      w.__emit = (text: string) => w.__rec.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: true })] });
      w.SpeechSynthesisUtterance = class { onend: any = null; onerror: any = null; constructor(public text: string) {} };
      Object.defineProperty(window, "speechSynthesis", { value: { speak(u: any) { setTimeout(() => u.onend?.(), 0); }, cancel() {} } });
      Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop() {} }] }) } });
    },
    [keyOf(0), keyOf(990)] as const,
  );
  await page.goto(`/cook/preview?${DS}`);
  const banner = page.getByRole("alert").filter({ hasText: "Time's up" });
  const talk = page.getByRole("group", { name: "Talk" });
  const say = (text: string) => page.evaluate((t) => (window as any).__emit(t), text);
  await expect(banner).toBeVisible();
  await page.getByRole("button", { name: "Start listening" }).click();
  await page.waitForFunction(() => !!(window as any).__rec);
  await say("cancel the timer");
  await expect(banner).toHaveCount(0);
  await expect(talk).toContainText("still running");
  await expect.poll(() => savedEnd(page, 990)).toBeNull();
  expect(await savedEnd(page, 0)).not.toBeNull();
  // Asked again, with no alert left, it means this meal's own.
  await say("cancel the timer");
  await expect.poll(() => savedEnd(page, 0)).toBeNull();
});
