/**
 * Ellie, Jan 1: "the swaps kind of look unintuitive here, like they're kind of misaligned. And also, I feel like when you add a
 * new thing, it should ask if you want to merge it with a different recipe, if it's like somewhat similar, and then if you
 * don't, then you can just skip it."
 */
import { expect, test, type Page } from "@playwright/test";
import { DS, reseed, sandboxQuery, weekTab } from "./helpers";

test.beforeEach(() => reseed());
const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const SHOTS = process.env.VARIANT_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).then(() => page.waitForTimeout(700)).then(() => page.screenshot({ path: `${SHOTS}/${name}.png` }));
};
const count = (table: string) => Number(sql(`select count(*) from ${table}`));

type Row = [raw: string, slot: string, selected?: boolean];
function recipe(title: string, rows: Row[], period = "main") {
  const id = sql(`insert into recipes (owner_id, title, servings, method, meal_periods) values (1, '${title}', 1, 'Put it together.', '{${period}}') returning id`).split("\n")[0].trim();
  sql(`insert into ingredients (recipe_id, raw, name, slot, selected, position) values ${rows.map(([raw, slot, on = true], i) => `(${id}, '${raw}', '${raw.replace(/^[\d/ ]+(g|cup|tbsp|tsp|slices)?\s*/, "")}', '${slot}', ${on}, ${i})`).join(",")}`);
  return id;
}
const SANDWICH = ["2 slices whole wheat bread", "90 g deli turkey breast", "20 g cheddar cheese", "10 g mustard"];
const sandwich = () => recipe("Turkey sandwich", SANDWICH.map((l): Row => [l, l.replace(/^\d+ (g|slices) /, "")]));
const linesOf = (id: string) => sql(`select string_agg(raw || case when selected then '' else ' (off)' end, ', ' order by position) from ingredients where recipe_id = ${id}`);

async function add(page: Page, title: string, lines: string[]) {
  await page.route("**/api/import", (r) => r.fulfill({ json: { recipe: { title, description: null, imageUrl: null, sourceUrl: null, sourceName: null, servings: 1, prepMinutes: null, cookMinutes: null, tags: [], ingredientLines: lines, stepLines: ["Put it together."], nutrition: null } } }));
  await page.goto(`/recipes/import?mode=text&${DS}`);
  await expect(async () => {
    await page.getByRole("textbox").fill("anything at all");
    await page.getByRole("button", { name: "Read it" }).click({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole("textbox", { name: "Recipe name" })).toHaveValue(title);
  await page.getByRole("button", { name: "Lunch" }).click();
  await page.getByRole("button", { name: "Save" }).last().click();
}
const ask = (page: Page) => page.getByRole("dialog", { name: "Merge with one you have?" });
test("M-1 merging adds a side to the saved recipe, unchosen, and makes no second recipe", async ({ page }) => {
  const id = sandwich();
  const before = count("recipes");
  await add(page, "Turkey sandwich with oranges", [...SANDWICH, "2 oranges"]);
  await expect(ask(page)).toContainText("Turkey sandwich with oranges looks a lot like this recipe.");
  await expect(ask(page).getByRole("definition")).toHaveText(["oranges"]);
  await shot(page, "merge-ask");
  expect(count("recipes"), "nothing is saved before she answers").toBe(before);
  await ask(page).getByRole("button", { name: "Merge" }).click();
  await expect(page).toHaveURL(new RegExp(`/recipes/${id}$`));
  expect(count("recipes")).toBe(before);
  expect(linesOf(id)).toBe(`${SANDWICH.join(", ")}, 2 oranges (off)`);
});

test("M-2 a swap goes on the ingredient it stands in for", async ({ page }) => {
  const id = sandwich();
  await add(page, "Turkey sandwich on sourdough", ["2 slices sourdough bread", ...SANDWICH.slice(1)]);
  await expect(ask(page).getByRole("definition")).toHaveText([/sourdough.* for .*bread/]);
  await ask(page).getByRole("button", { name: "Merge" }).click();
  await expect(page).toHaveURL(new RegExp(`/recipes/${id}$`));
  expect(sql(`select count(*) from ingredients where recipe_id = ${id} and not selected and slot = (select slot from ingredients where recipe_id = ${id} and raw = '${SANDWICH[0]}')`)).toBe("1");
});

test("M-3 Keep separate adds it as its own recipe, and a different dish isn't asked about", async ({ page }) => {
  const id = sandwich();
  const before = count("recipes");
  await add(page, "Turkey sandwich with oranges", [...SANDWICH, "2 oranges"]);
  await ask(page).getByRole("button", { name: "Keep separate" }).click();
  await expect.poll(() => count("recipes")).toBe(before + 1);
  await expect(page).toHaveURL(/\/recipes\/\d+$/);
  expect(linesOf(id), "the saved one is as it was").toBe(SANDWICH.join(", "));
  await add(page, "Tofu noodle soup", ["200 g tofu", "90 g rice noodles", "500 ml broth"]);
  await expect.poll(() => count("recipes")).toBe(before + 2);
  await expect(ask(page)).toHaveCount(0);
});

/** The recipe's sheet, from the wheel. */
async function sheetOf(page: Page, title: string) {
  sql("insert into lists (name) select 'Rotation' where not exists (select 1 from lists where name = 'Rotation')");
  sql(`insert into list_recipes (list_id, recipe_id) select l.id, r.id from lists l, recipes r where l.name = 'Rotation' and r.title = '${title}'`);
  sql(`update plan_meals set recipe_id = (select id from recipes where title = '${title}'), title = '${title}', status = 'done' where plan_key = 'mon-dinner'`);
  await page.goto(`/?${DS}`);
  const history = await weekTab(page, "History");
  await history.getByRole("button", { name: new RegExp(`^${title}`) }).first().click();
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet.getByRole("tabpanel").getByRole("listitem").first()).toBeVisible();
  return sheet;
}

test("M-4 several chosen together are a row each, amounts in one column and every arrow on one edge", async ({ page }) => {
  recipe("Beef bowl", [
    ["1/4 cup rice", "Base"], ["1/2 cup bone broth rice", "Base", false], ["1/2 cup ground beef", "Meat"],
    ["1/2 tbsp Japanese BBQ sauce", "Seasoning"], ["Salt", "Seasoning"], ["1 tsp chilli oil crunch", "Seasoning"], ["Green onions", "Seasoning", false],
    ["1/4 cup zucchini", "Vegetables"], ["1/4 cup onions", "Vegetables"], ["1/4 cup peas", "Vegetables"], ["1/4 cup cabbage", "Vegetables", false],
    ["1 fried egg", "fried egg"],
  ]);
  const sheet = await sheetOf(page, "Beef bowl");
  const panel = sheet.getByRole("tabpanel");
  await shot(page, "swap-rows");
  const amounts = panel.getByRole("textbox", { name: "Amount" });
  await expect(amounts, "rice, beef, three seasonings, three vegetables, egg").toHaveCount(9);
  const lefts = await amounts.evaluateAll((all) => [...new Set(all.map((e) => Math.round(e.getBoundingClientRect().left)))]);
  expect(lefts).toHaveLength(1);
  const rights = await panel.locator("button[aria-expanded] > svg").evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().right)));
  expect(rights).toHaveLength(3);
  expect(new Set(rights).size).toBe(1);
  // Each amount is level with its own food.
  // Measured together, since the sheet may still be sliding up.
  const off = await panel.evaluate((el) => {
    const mid = (e: Element) => ((b) => b.top + b.height / 2)(e.getBoundingClientRect());
    const peas = [...el.querySelectorAll("span")].find((e) => e.textContent === "peas")!;
    return Math.abs(mid(peas) - mid(el.querySelectorAll('textarea[aria-label="Amount"]')[7]));
  });
  expect(off).toBeLessThan(3);
  await panel.getByRole("button", { name: /zucchini \+ .*onions \+ .*peas/ }).click();
  await expect(panel.getByRole("group", { name: "Choose any" }).getByRole("button")).toHaveCount(4);
  await panel.getByRole("group", { name: "Choose any" }).scrollIntoViewIfNeeded();
  await shot(page, "swap-rows-open");
  await panel.getByRole("group", { name: "Choose any" }).getByRole("button", { name: /onions/ }).click();
  await expect(amounts).toHaveCount(8);
});

test("M-5 a merged side can join the recipe, or go", async ({ page }) => {
  const id = recipe("Beef bowl", [["1/4 cup rice", "Base"], ["1/2 cup ground beef", "Meat"], ["2 oranges", "oranges", false], ["1 apple", "apple", false]]);
  const sheet = await sheetOf(page, "Beef bowl");
  const sides = sheet.getByRole("region", { name: "Sides" });
  await expect(sides.getByRole("listitem")).toHaveCount(2);
  await sides.getByRole("button", { name: /oranges/ }).first().click();
  await shot(page, "merged-side");
  await sides.getByRole("button", { name: "Add oranges to the recipe" }).click();
  await expect(sides.getByRole("listitem")).toHaveCount(1);
  await expect.poll(() => linesOf(id)).toContain("2 oranges, 1 apple (off)");
  await sides.getByRole("button", { name: /apple/ }).first().click();
  await sides.getByRole("button", { name: "Remove apple" }).click();
  await expect(sides).toHaveCount(0);
  await expect.poll(() => linesOf(id)).not.toContain("apple");
});
