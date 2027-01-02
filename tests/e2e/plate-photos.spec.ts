// Ellie, Jan 1, 2027: "maybe merged recipes can show like multiple photos", then "Swipe the plate".
import { expect, test, type Page } from "@playwright/test";
import { DS, reseed, sandboxQuery, weekTab } from "./helpers";

const sql = (q: string) => sandboxQuery(q.replace(/\s+/g, " "));
const COLORS: Record<string, string> = { a: "tomato", b: "teal", c: "gold", old: "black", meal: "gray" };

/** A recipe with these photos, opened from History. `position` 0 is the main one. */
async function open(page: Page, photos: { url: string; position: number; meal?: boolean }[], title = "Yogurt bowl") {
  reseed();
  const id = sql(`insert into recipes (owner_id,title,servings,method,meal_periods) values (1,'${title}',1,'Stir.','{breakfast}') returning id`).split("\n")[0].trim();
  sql(`insert into ingredients (recipe_id,raw,name,position) select ${id}, n || ' g food ' || n, 'food ' || n, n from generate_series(1,24) n`);
  sql(`update plan_meals set recipe_id=${id}, title='${title}', status='done', period='breakfast' where plan_key='mon-dinner'`);
  for (const p of photos) sql(`insert into photos (recipe_id,storage_path,url,position,is_cover,plan_meal_id) values (${id},'${p.url}','https://x.test/${p.url}.svg',${p.position},${p.position === 0},${p.meal ? "(select id from plan_meals where plan_key='mon-dinner' limit 1)" : "null"})`);
  await page.route("https://x.test/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${COLORS[/(\w+)\.svg/.exec(r.request().url())![1]]}"/></svg>` }));
  await page.goto(`/?${DS}`);
  const history = await weekTab(page, "History");
  await history.getByRole("button", { name: new RegExp(`^${title}`) }).first().click();
  const sheet = page.getByRole("dialog", { name: title });
  await sheet.getByRole("listitem").first().waitFor();
  await expect(page.locator("[data-photo-flight]")).toHaveCount(0);
  await page.waitForTimeout(700);
  return sheet;
}
const three = [{ url: "a", position: 0 }, { url: "b", position: 1 }, { url: "c", position: 2 }];

test("PP-1 the plate swipes through the main photo and the merged ones, and the dots follow", async ({ page }) => {
  const sheet = await open(page, [{ url: "old", position: -1 }, ...three, { url: "meal", position: 3, meal: true }]);
  const plate = sheet.locator("[data-plate-photos]");
  const srcs = await plate.locator("img").evaluateAll((all) => all.map((i) => (i as HTMLImageElement).src.slice(-5, -4)));
  expect(srcs, "not one she replaced, nor one meal's").toEqual(["a", "b", "c"]);
  await expect(sheet.locator("[data-dot]")).toHaveCount(3);

  await plate.hover();
  await page.mouse.wheel(70, 0);
  await expect(sheet.getByRole("button", { name: "Photo 2 of 3. Next" })).toBeVisible();
  await expect(sheet.locator("[data-dot]").nth(1)).toHaveAttribute("data-dot", "on");
  // It settles on a whole photo, not between two.
  await expect.poll(() => plate.evaluate((e) => Math.abs(e.scrollLeft - e.clientWidth))).toBeLessThanOrEqual(1);
});

test("PP-2 the dots turn the plate too, from a keyboard as well, and come round again", async ({ page }) => {
  const sheet = await open(page, three);
  for (const at of [1, 2, 3]) {
    const dots = sheet.getByRole("button", { name: `Photo ${at} of 3. Next` });
    await expect(dots).toBeVisible();
    expect((await dots.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (at === 2) { await dots.focus(); await page.keyboard.press("Enter"); } else await dots.click();
  }
  await expect(sheet.getByRole("button", { name: "Photo 1 of 3. Next" })).toBeVisible();
  // The strip itself isn't a second stop on the way.
  expect(await sheet.locator("[data-plate-photos]").evaluate((e) => (e as HTMLElement).tabIndex)).toBe(-1);
});

for (const title of ["Yogurt bowl", "Slow cooker chicken and white bean chili with lime and a lot of cilantro"])
  test(`PP-3 the dots sit 10px under the plate and clear of what follows: ${title.slice(0, 11)}`, async ({ page }) => {
    const sheet = await open(page, three, title);
    const plate = (await sheet.locator("[data-recipe-photo]").boundingBox())!;
    const dots = await sheet.locator("[data-dot]").evaluateAll((all) => all.map((d) => d.getBoundingClientRect().toJSON()));
    expect(dots[0].top - plate.y - plate.height).toBeCloseTo(10, 0);
    expect((dots[0].left + dots[2].right) / 2).toBeCloseTo(plate.x + plate.width / 2, 0);
    const button = (await sheet.getByRole("button", { name: /^Photo 1 of 3/ }).boundingBox())!;
    const next = (await sheet.locator("header + *").boundingBox())!;
    expect(next.y - button.y - button.height).toBeGreaterThanOrEqual(-0.5);
  });

test("PP-4 a recipe with one photo looks as it did: no dots, and nothing moved down for them", async ({ page }) => {
  const sheet = await open(page, [{ url: "old", position: -1 }, three[0]]);
  await expect(sheet.locator("[data-recipe-photo] img")).toHaveCount(1);
  await expect(sheet.locator("[data-dot], [data-plate-photos]")).toHaveCount(0);
  expect(await sheet.locator("header").evaluate((e) => getComputedStyle(e).paddingBottom)).toBe("0px");
});

test("PP-5 scrolling the recipe from on top of the plate still works", async ({ page }) => {
  const sheet = await open(page, three);
  await sheet.locator("[data-plate-photos]").hover();
  const before = (await sheet.locator("header").boundingBox())!.y;
  await page.mouse.wheel(0, 120);
  await expect.poll(async () => before - (await sheet.locator("header").boundingBox())!.y).toBeGreaterThan(60);
});

test("PP-6 tapping the plate opens the photo sheet on the main photo, whichever was showing", async ({ page }) => {
  const sheet = await open(page, three);
  await sheet.getByRole("button", { name: "Photo 1 of 3. Next" }).click();
  await expect(sheet.getByRole("button", { name: "Photo 2 of 3. Next" })).toBeVisible();
  await page.waitForTimeout(500);
  await sheet.locator("[data-plate-photos]").click();
  const photo = page.getByRole("dialog", { name: "Photo" });
  await expect(photo).toBeVisible();
  await expect(photo.locator("img").first()).toHaveAttribute("src", /a\.svg/);
  await expect.poll(() => sheet.locator("[data-plate-photos]").evaluate((e) => e.scrollLeft)).toBe(0);
});
