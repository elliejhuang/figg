/** Ellie, Dec 27: notes for next time, changing a recipe before it goes on the wheel, and a grid of every meal made. */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { DS, pinClock, reseed, sandboxQuery as sql } from "./helpers";

test.beforeEach(async ({ page }) => {
  reseed();
  await pinClock(page);
});

const made = (key: string, extra = "") => sql(`update plan_meals set status = 'done'${extra} where plan_key = '${key}'`);
const madeIt = async (page: Page, title: string) => {
  const card = page.locator("article").filter({ hasText: title }).first();
  await card.getByRole("button", { name: "Made it" }).press("Enter");
  return page.getByRole("dialog", { name: "Cooked" });
};
const tiles = (page: Page) => page.locator("[data-made]");

test("notes sit under the steps, on the open card and in the recipe, never at the top", async ({ page }) => {
  made("mon-snack", ", note = 'Ripe pear next time'");
  sql("update recipes set notes = 'Use the blue bowl' where title = 'Cottage cheese and pear'");
  await page.goto(`/?${DS}`);
  const card = page.locator("article").filter({ hasText: "Cottage cheese and pear" }).first();
  await card.locator("[data-meal-toggle]").click();
  await expect(card.locator("[data-notes]")).toHaveCount(0);
  await card.getByRole("tab", { name: "Steps" }).click();
  await expect(card.locator("[data-notes]")).toHaveText(/Use the blue bowl\s*Dec 14: Ripe pear next time/);
  const notes = (await card.locator("[data-notes]").boundingBox())!;
  const step = (await card.getByText("Slice pear over cottage cheese.").boundingBox())!;
  expect(notes.y).toBeGreaterThan(step.y);
});

test("adding a meal to the wheel opens its recipe for tweaks, on the steps, with room for a note", async ({ page }) => {
  await page.goto(`/?${DS}`);
  const sheet = await madeIt(page, "Cottage cheese and pear");
  await sheet.getByRole("radio", { name: "4 stars" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await sheet.getByRole("button", { name: "Add to wheel" }).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  await expect(recipe.getByRole("heading", { name: "Any tweaks for next time?" })).toBeVisible();
  await expect(recipe.getByRole("tab", { name: "Steps" })).toHaveAttribute("aria-selected", "true");
  await expect(recipe.getByText("It’s on your wheel.")).toBeVisible();
  await expect(recipe.getByRole("button", { name: "Delete recipe" })).toHaveCount(0);
  const step = recipe.getByRole("textbox", { name: "Step" }).first();
  await step.fill("Slice half a pear on top.");
  await step.press("Enter");
  await recipe.getByRole("textbox", { name: "Notes" }).fill("Good with honey");
  // Closing saves what's still being typed.
  await recipe.getByRole("button", { name: "Done" }).click();
  await expect(recipe).toHaveCount(0);
  await expect.poll(() => sql("select method || '|' || notes from recipes where notes is not null")).toBe("Slice half a pear on top.|Good with honey");
  expect(sql("select count(*) from list_recipes")).toBe("1");
});

test("the rating asks for tweaks on the full recipe, with no note box of its own, and keeps an older note", async ({ page }) => {
  sql("update plan_meals set note = 'Ripe pear' where plan_key = 'mon-snack'");
  await page.goto(`/?${DS}`);
  const sheet = await madeIt(page, "Cottage cheese and pear");
  await expect(sheet.getByRole("textbox")).toHaveCount(0);
  await sheet.getByRole("radio", { name: "4 stars" }).click();
  await sheet.getByRole("button", { name: "Any tweaks for next time?" }).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  await expect(recipe.getByRole("heading", { name: "Any tweaks for next time?" })).toBeVisible();
  await expect(recipe.getByText("It’s on your wheel.")).toHaveCount(0);
  await expect(recipe.locator("[data-last-note]")).toHaveText(/Ripe pear/);
  await recipe.getByRole("textbox", { name: "Notes" }).fill("Less pear");
  // Escape closes only the recipe; the rating is still there, as it was.
  await page.keyboard.press("Escape");
  await expect(recipe).toHaveCount(0);
  await expect(sheet.getByRole("radio", { name: "4 stars" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: "Done" }).click();
  await sheet.getByRole("button", { name: "Add to wheel" }).click();
  // The recipe has been looked at already, so it isn't opened a second time.
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 8000 });
  await expect.poll(() => sql("select notes from recipes where title = 'Cottage cheese and pear'")).toBe("Less pear");
  expect(sql("select rating || note from plan_meals where plan_key = 'mon-snack'")).toBe("4Ripe pear");
});

test("not adding it to the wheel ends there, and 3 stars isn't asked", async ({ page }) => {
  await page.goto(`/?${DS}`);
  let sheet = await madeIt(page, "Cottage cheese and pear");
  await sheet.getByRole("radio", { name: "5 stars" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await sheet.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  sheet = await madeIt(page, "Black bean and sweet potato tacos");
  await sheet.getByRole("radio", { name: "3 stars" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the profile shows every time a meal was made, each with its own photo", async ({ page }) => {
  made("mon-snack", ", rating = 5");
  made("tue-dinner");
  // Made again: the same recipe on another day.
  sql(`insert into plan_meals (week_id, recipe_id, plan_key, date, period, position, title, status) select week_id, recipe_id, 'again', '2026-12-16', period, 0, title, 'done' from plan_meals where plan_key = 'mon-snack'`);
  sql(`insert into photos (recipe_id, storage_path, url, is_cover, plan_meal_id) select recipe_id, 'x', case plan_key when 'again' then '/vercel.svg' else '/next.svg' end, plan_key <> 'again', id from plan_meals where plan_key in ('mon-snack', 'again')`);
  sql("update plan_meals set status = 'skipped' where plan_key = 'mon-lunch'");
  await page.goto(`/?${DS}`);
  await page.getByRole("link", { name: "Your profile" }).click();
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await expect(page.getByText("3 meals", { exact: true })).toBeVisible();
  await expect(tiles(page)).toHaveText([/Cottage cheese and pear\s*Dec 16/, /Chicken and broccoli\s*Dec 15/, /Cottage cheese and pear\s*Dec 14/]);
  await expect(tiles(page).nth(0).locator("img")).toHaveAttribute("src", "/vercel.svg");
  await expect(tiles(page).nth(2).locator("img")).toHaveAttribute("src", "/next.svg");

  // Ellie, Dec 27: "clicking on the recipe should pull up the recipe first not ur rating".
  await tiles(page).nth(0).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  await expect(recipe.getByRole("tab", { name: "Ingredients" })).toHaveAttribute("aria-selected", "true");
  await expect(recipe.getByRole("button", { name: "Delete recipe" })).toHaveCount(0);
  const rate = recipe.getByRole("button", { name: "Rate: Cottage cheese and pear" });
  await expect(rate).toHaveText(/Made Dec 16\s*Rate/);
  await rate.click();
  await expect(recipe).toHaveCount(0);
  await page.getByRole("radio", { name: "2 stars" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(tiles(page).nth(0).getByRole("img", { name: "2 out of 5 stars" })).toBeVisible();
  // The first time keeps its own rating.
  await expect(tiles(page).nth(2).getByRole("img", { name: "5 out of 5 stars" })).toBeVisible();
});

test("a photo added in the grid is sent with the meal it's of", async ({ page }) => {
  made("mon-snack");
  const id = sql("select id from plan_meals where plan_key = 'mon-snack'");
  let body = "";
  await page.route("**/api/photos", (r) => {
    body = r.request().postDataBuffer()!.toString("latin1");
    return r.fulfill({ json: { photos: [{ url: "/vercel.svg" }] } });
  });
  await page.goto(`/profile?${DS}`);
  await tiles(page).first().click();
  await page.getByRole("button", { name: /^Rate:/ }).click();
  await expect(page.getByRole("dialog", { name: "Cooked" })).toBeVisible();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("dialog").getByRole("button", { name: "Change photo" })).toBeVisible();
  expect(body).toMatch(new RegExp(`name="mealId"\\s+${id}\\s`));
});

// Ellie, Dec 30: "Old photo should show up if it's a repeat recipe maybe options to update photo but this feels like a brand new one".
test("rating a repeat starts with the photo it already has, and a new one takes its place", async ({ page }) => {
  sql("insert into photos (recipe_id, storage_path, url, is_cover) select recipe_id, 'x', '/next.svg', true from plan_meals where plan_key = 'mon-snack'");
  sql("update recipes set plate = 'cherries', photo_focus_x = 20, photo_zoom = 1.5 where title = 'Cottage cheese and pear'");
  let body = "";
  await page.route("**/api/photos", (r) => {
    body = r.request().postDataBuffer()!.toString("latin1");
    sql("update photos set url = '/vercel.svg'");
    return r.fulfill({ json: { photos: [{ url: "/vercel.svg" }] } });
  });
  await page.goto(`/?${DS}`);
  let sheet = await madeIt(page, "Cottage cheese and pear");
  const photo = () => sheet.getByRole("button", { name: "Change photo" }).locator("img");
  await expect(photo()).toHaveAttribute("src", "/next.svg");
  await expect(photo()).toHaveCSS("object-position", "20% 50%");
  await expect(sheet.getByRole("button", { name: "Add photo" })).toHaveCount(0);
  // Ellie, Dec 30: "It should have the plate around it too".
  await expect(sheet.locator("[data-plate=cherries]")).toBeVisible();
  // Only the photo is the old one: this time hasn't been rated yet.
  await expect(sheet.getByRole("radio", { checked: true })).toHaveCount(0);

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await sheet.locator("input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await expect(photo()).toHaveAttribute("src", "/vercel.svg");
  await expect(photo()).toHaveCSS("object-position", "50% 50%");
  await expect(sheet.locator("[data-plate=cherries]")).toBeVisible();
  expect(body).toMatch(/name="cover"\s+1\s/);
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Opened straight from its address, it's there too.
  await page.goto(`/?${DS}&cooked=${sql("select id from plan_meals where plan_key = 'mon-snack'")}`);
  sheet = page.getByRole("dialog", { name: "Cooked" });
  await expect(photo()).toHaveAttribute("src", "/vercel.svg");
});

test("a repeat finds its photo on an older copy of the dish, and a dish with none still says Add photo", async ({ page }) => {
  sql("insert into recipes (title, owner_id) values ('Cottage cheese and pear', 1)");
  sql("insert into photos (recipe_id, storage_path, url, is_cover) select max(id), 'x', '/next.svg', true from recipes where title = 'Cottage cheese and pear'");
  await page.goto(`/?${DS}`);
  let sheet = await madeIt(page, "Cottage cheese and pear");
  await expect(sheet.getByRole("button", { name: "Change photo" }).locator("img")).toHaveAttribute("src", "/next.svg");
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  sheet = await madeIt(page, "Black bean and sweet potato tacos");
  await expect(sheet.getByRole("button", { name: "Add photo" }).locator("[data-plate]")).toBeVisible();
});

test("with nothing made yet, the profile says what will be there", async ({ page }) => {
  await page.goto(`/profile?${DS}`);
  await expect(page.getByText("Meals you make show up here.")).toBeVisible();
});

const recipesMade = async (page: Page) => {
  await page.goto(`/plan/import?${DS}`);
  await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
  await page.getByRole("button", { name: "About me", exact: true }).click();
  await page.getByRole("button", { name: /^Recipe history/ }).click();
  return page.locator("[data-history] [data-card]");
};

test("Recipe history lines up: every picture on a plate, the fig where there's none, and no meal, date or count", async ({ page }) => {
  made("mon-snack", ", rating = 4");
  made("tue-dinner");
  made("mon-lunch", ", rating = 5");
  sql(`insert into plan_meals (week_id, recipe_id, plan_key, date, period, position, title, status) select week_id, recipe_id, 'again', '2026-12-16', period, 0, title, 'done' from plan_meals where plan_key = 'mon-snack'`);
  sql(`insert into photos (recipe_id, storage_path, url, is_cover) select recipe_id, 'x', '/vercel.svg', true from plan_meals where plan_key = 'mon-snack'`);
  const cards = await recipesMade(page);
  await expect(cards).toHaveCount(6);
  await expect(cards.locator("[data-plate]")).toHaveCount(6);
  await expect(cards.locator("img")).toHaveCount(1);
  await expect(cards.locator("[data-fig=photo]")).toHaveCount(5);
  const names = await cards.evaluateAll((all) => all.map((c) => c.querySelector(".font-semibold")!.getBoundingClientRect().left));
  expect(new Set(names.map(Math.round)).size).toBe(1);
  // Ellie: "you kind of don't need the labels of like breakfast December 16th 2 times".
  await expect(cards.filter({ hasText: /Snack|Lunch|Dinner|Dec \d|times/ })).toHaveCount(0);
});

test("Recipe history has the whole wheel after what was made, each dish once, and Recipes I've made has only those", async ({ page }) => {
  made("mon-snack", ", rating = 4");
  made("mon-lunch", ", rating = 5");
  // A dish that is on the wheel under another copy.
  sql("update recipes set title = 'Chicken, Farro & Cucumber Salad' where title = 'Spicy peanut noodles'");
  const cards = await recipesMade(page);
  await expect(cards).toHaveText([/^Cottage cheese and pear/, /^Chicken, farro and cucumber salad/, /^Banana oat pancakes/, /^Lemon herb roast chicken/]);
  await expect(cards.nth(3)).not.toContainText("Rate");
  await page.getByRole("button", { name: "Recipes I’ve made", exact: true }).click();
  await expect(cards).toHaveText([/^Cottage cheese and pear/, /^Chicken, farro/]);
  await page.getByRole("button", { name: "All", exact: true }).click();
  // One with no meal to rate opens as a recipe, and a change made there shows in the list.
  await cards.nth(2).getByRole("button").click();
  const recipe = page.getByRole("dialog", { name: "Banana oat pancakes" });
  await expect(recipe.getByRole("tab", { name: "Ingredients" })).toBeVisible();
  sql("update recipes set title = 'Banana pancakes' where title = 'Banana oat pancakes'");
  await page.keyboard.press("Escape");
  await expect(recipe).toHaveCount(0);
  await expect(cards.nth(2)).toContainText("Banana pancakes");
});

/** Drags a card sideways by `dx`. */
const swipe = async (page: Page, card: Locator, dx: number) => {
  await card.scrollIntoViewIfNeeded();
  const b = (await card.boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(350);
};

test("Recipe history: swipe left edits the rating; swipe right deletes, which Claude no longer hears but the wheel keeps", async ({ page }) => {
  made("mon-snack", ", rating = 1");
  made("mon-lunch", ", rating = 5");
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => void ((window as unknown as { copied: string }).copied = String(t)) } }));
  const copied = async () => {
    await page.getByRole("button", { name: "Copy for Claude" }).click();
    return page.evaluate(() => (window as unknown as { copied: string }).copied.split("Plan my next week")[0]);
  };
  const cards = await recipesMade(page);
  await page.waitForTimeout(500);
  await expect(page.getByText("Deleting hides it from Claude, not your wheel.")).toBeVisible();
  await expect(page.getByText(/swipe right/i)).toHaveCount(0);
  const row = (name: string) => page.locator("[data-history] li").filter({ hasText: name });

  await swipe(page, row("Cottage cheese and pear"), -130);
  await row("Cottage cheese and pear").getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("radio", { name: "2 stars" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(row("Cottage cheese and pear").getByRole("img", { name: "2 out of 5 stars" })).toBeVisible();
  expect(await copied()).toContain("Recipes I don't like: Cottage cheese and pear (2/5)");

  const wheel = sql("select count(*) from recipes") + sql("select count(*) from list_recipes");
  await swipe(page, row("Cottage cheese and pear"), 130);
  await row("Cottage cheese and pear").getByRole("button", { name: "Delete" }).click();
  await swipe(page, row("Banana oat pancakes"), 130);
  await row("Banana oat pancakes").getByRole("button", { name: "Delete" }).click();
  await expect(cards).toHaveCount(3);
  expect(await copied()).not.toContain("Cottage cheese");
  expect(sql("select count(*) from recipes") + sql("select count(*) from list_recipes")).toBe(wheel);
  expect(sql("select rating from plan_meals where plan_key = 'mon-snack'")).toBe("2");

  // It stays deleted next time, and can be put back.
  await page.waitForTimeout(400);
  await page.reload();
  await recipesMade(page);
  await expect(cards).toHaveCount(3);
  await page.locator("[data-history]").getByRole("button", { name: "Put back 2" }).click();
  await expect(cards).toHaveCount(5);
  expect(await copied()).toContain("Cottage cheese and pear (2/5)");
});

test("one swipe left on a recipe with no meal to rate does nothing, and a short one snaps back", async ({ page }) => {
  made("mon-snack");
  await recipesMade(page);
  await page.waitForTimeout(500);
  const row = (name: string) => page.locator("[data-history] li").filter({ hasText: name });
  await swipe(page, row("Banana oat pancakes"), -130);
  await expect(row("Banana oat pancakes").getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await swipe(page, row("Cottage cheese and pear"), 30);
  await expect(row("Cottage cheese and pear").getByRole("button", { name: "Delete" })).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a new recipe's photo sits on a plate before it's saved, and stays on that plate", async ({ page }) => {
  await page.route("**/api/import", (r) => r.fulfill({ json: { recipe: { title: "Miso eggplant", imageUrl: "/vercel.svg", servings: 2, tags: [], nutrition: null, ingredientLines: ["1 eggplant"], stepLines: ["Roast it."] } } }));
  await page.goto(`/recipes/import?mode=text&${DS}`);
  await page.getByRole("textbox").first().fill("Miso eggplant");
  await page.getByRole("button", { name: /^(Read|Import)/ }).click();
  const photo = page.getByRole("img", { name: /Photo in its circle/ });
  await expect(photo).toBeVisible();
  const rim = await photo.locator("xpath=preceding-sibling::*[1]").innerHTML();
  const lunch = page.getByRole("button", { name: "Lunch" });
  await lunch.click();
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect.poll(() => sql("select plate is not null from recipes where title = 'Miso eggplant'")).toBe("t");
  await page.waitForURL(/\/recipes\/\d+$/);
  await expect.poll(() => page.locator("svg").evaluateAll((all, saved) => all.some((s) => s.innerHTML === saved), rim)).toBe(true);
});

test("last week and Recipe history: a tap opens the recipe, and the rating is in it", async ({ page }) => {
  made("mon-snack", ", rating = 4");
  await page.goto(`/plan/import?${DS}`);
  const card = page.getByRole("article", { name: /Cottage cheese and pear/ });
  await card.getByRole("button", { name: "Open Cottage cheese and pear" }).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  await expect(recipe.getByRole("button", { name: "Change rating: Cottage cheese and pear" })).toHaveText(/Made Dec 14/);
  await page.keyboard.press("Escape");
  await expect(recipe).toHaveCount(0);

  await card.getByRole("button", { name: "Open Cottage cheese and pear" }).click();
  await recipe.getByRole("button", { name: /^Change rating/ }).click();
  await page.getByRole("radio", { name: "2 stars" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(card.getByRole("img", { name: "2 out of 5 stars" })).toBeVisible();

  await page.reload();
  const cards = await recipesMade(page);
  await cards.first().getByRole("button", { name: "Open Cottage cheese and pear" }).click();
  await expect(recipe.getByRole("tab", { name: "Ingredients" })).toBeVisible();
});

test("what was written each week is kept, and last week's words from the phone go in first", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => {} } });
    if (!localStorage.getItem("recipe-box:week-checkin@1")) localStorage.setItem("recipe-box:week-checkin@1", JSON.stringify({ text: { how: "Too much chicken" }, notes: "Away Friday" }));
  });
  sql("update plan_weeks set created_at = '2026-12-13 12:00'");
  await page.goto(`/plan/import?${DS}`);
  await expect.poll(() => sql("select written_on || how || notes from week_notes")).toBe("2026-12-13Too much chickenAway Friday");
  // Still in the boxes, to write over.
  await expect(page.getByRole("textbox", { name: "How last week went" })).toHaveValue("Too much chicken");
  await page.getByRole("textbox", { name: "How last week went" }).fill("Loved the tacos");
  await page.getByRole("textbox", { name: "Additional notes" }).fill("");
  await page.getByRole("button", { name: "Copy for Claude" }).click();
  await expect.poll(() => sql("select string_agg(how, '|' order by written_on) from week_notes")).toBe("Too much chicken|Loved the tacos");
  // Ellie, Dec 28: "separated by input field and should be near the input fields". Nothing was ever left over, so that box has none.
  const past = page.getByRole("button", { name: /^Past notes/ });
  await expect(past).toHaveCount(2);
  for (const [label, words] of [["How last week went", "Too much chicken"], ["Additional notes", "Away Friday"]]) {
    const button = page.getByRole("button", { name: `Past notes: ${label}` });
    const [b, field] = [(await button.boundingBox())!, (await page.getByRole("textbox", { name: label }).boundingBox())!];
    expect(b.y).toBeGreaterThan(field.y);
    expect(b.y + b.height).toBeLessThanOrEqual(field.y + field.height);
    await button.click();
    const sheet = page.getByRole("dialog", { name: label });
    await expect(sheet.getByRole("listitem")).toHaveText([new RegExp(`December 13, 2026\\s*${words}$`)]);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  }
});

// Ellie, Dec 30: "should be able to choose plate & adjust photo when adding to wheel", "go back on that page to the previous page".
test("adding to the wheel lets her pick the plate, adjust the photo and go back to the rating", async ({ page }) => {
  sql("insert into photos (recipe_id, storage_path, url, is_cover) select recipe_id, 'x', '/next.svg', true from plan_meals where plan_key = 'mon-snack'");
  const saved = () => sql("select coalesce(plate, '') || ' ' || (photo_zoom > 1) from recipes where title = 'Cottage cheese and pear'");
  await page.goto(`/?${DS}`);
  const sheet = await madeIt(page, "Cottage cheese and pear");
  await sheet.getByRole("radio", { name: "5 stars" }).click();
  await sheet.getByRole("button", { name: "Done" }).click();
  await sheet.getByRole("button", { name: "Back to the rating" }).click();
  await expect(sheet.getByRole("heading", { name: "How did it go?" })).toBeVisible();
  await expect(sheet.getByRole("radio", { name: "5 stars" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: "Done" }).click();

  const other = sheet.getByRole("radiogroup", { name: "Plate" }).locator('[aria-checked="false"]').last();
  const label = (await other.getAttribute("aria-label"))!;
  await other.click();
  await expect(sheet.getByRole("radio", { name: label })).toHaveAttribute("aria-checked", "true");
  await expect.poll(saved).toMatch(/^\S+ false$/);
  const plate = saved().split(" ")[0];

  await sheet.getByRole("button", { name: "Adjust photo" }).click();
  const photo = page.getByRole("dialog", { name: "Photo" });
  await expect(photo.getByRole("radio", { name: label })).toHaveAttribute("aria-checked", "true");
  await photo.getByRole("slider", { name: "Zoom" }).fill("2");
  await photo.getByRole("button", { name: "Save photo" }).click();
  await expect(photo).toHaveCount(0);
  await expect.poll(saved).toBe(`${plate} true`);
  await expect(sheet.locator("[data-dish] img")).toHaveCSS("transform", "matrix(2, 0, 0, 2, 0, 0)");

  // Escape in the photo sheet closes only that.
  await sheet.getByRole("button", { name: "Adjust photo" }).click();
  await page.keyboard.press("Escape");
  await expect(photo).toHaveCount(0);
  await sheet.getByRole("button", { name: "Add to wheel" }).click();
  await expect(page.getByText("It’s on your wheel.")).toBeVisible({ timeout: 8000 });
  expect(sql("select count(*) from list_recipes")).toBe("1");
});

test("a meal made earlier can go on the wheel from History and from the profile", async ({ page }) => {
  made("mon-snack", ", rating = 3");
  made("tue-dinner");
  await page.goto(`/?${DS}`);
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("button", { name: "Add to your wheel: Cottage cheese and pear" }).click();
  const sheet = page.getByRole("dialog", { name: "Cooked" });
  await expect(sheet.getByRole("button", { name: "Back to the rating" })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Add to wheel" }).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  await expect(recipe.getByText("It’s on your wheel.")).toBeVisible({ timeout: 8000 });
  await recipe.getByRole("button", { name: "Done" }).click();
  await expect(recipe).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add to your wheel: Cottage cheese and pear" })).toHaveCount(0);
  expect(sql("select rating from plan_meals where plan_key = 'mon-snack'")).toBe("3");

  await page.goto(`/profile?${DS}`);
  await tiles(page).filter({ hasText: "Cottage cheese" }).click();
  await expect(recipe.getByRole("button", { name: /^Change rating/ })).toBeVisible();
  await expect(recipe.getByRole("button", { name: "Add to your wheel" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await tiles(page).filter({ hasText: "Chicken and broccoli" }).click();
  await page.getByRole("button", { name: "Add to your wheel" }).click();
  await sheet.getByRole("button", { name: "Add to wheel" }).click();
  await expect.poll(() => sql("select count(*) from list_recipes")).toBe("2");
});

// Ellie, Dec 30: "Should be able to press enter in notes to self".
test("return starts a new line in the notes", async ({ page }) => {
  await page.goto(`/?${DS}`);
  const sheet = await madeIt(page, "Cottage cheese and pear");
  await sheet.getByRole("button", { name: "Any tweaks for next time?" }).click();
  const recipe = page.getByRole("dialog", { name: "Cottage cheese and pear" });
  const notes = recipe.getByRole("textbox", { name: "Notes" });
  await notes.click();
  await page.keyboard.type("Less pear");
  await page.keyboard.press("Enter");
  await page.keyboard.type("More honey");
  await expect(notes).toBeFocused();
  await recipe.getByRole("button", { name: "Done" }).click();
  await expect.poll(() => sql("select replace(notes, chr(10), '/') from recipes where title = 'Cottage cheese and pear'")).toBe("Less pear/More honey");
});
