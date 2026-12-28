/** Ellie, Dec 28: goals: "make sure each is a diff color but still in color scheme". */
import { expect, test } from "@playwright/test";
import { DS, pinClock, reseed } from "./helpers";

const ALL = { goals: ["Lose fat", "Build muscle", "More energy", "Maintain", "Eat more plants", "Sleep better", "Gut health", "Try new foods"], otherGoal: "Cook more" };

test.beforeEach(async ({ page }) => {
  reseed();
  await pinClock(page);
  await page.addInitScript((s) => localStorage.setItem("recipe-box:week-checkin@1", s), JSON.stringify(ALL));
});

for (const [where, path] of [["Plan next week", "/plan/import"], ["Edit profile", "/account"]] as const) {
  test(`every chosen goal has its own colour on ${where}`, async ({ page }) => {
    await page.goto(`${path}?${DS}`);
    if (path === "/plan/import") {
      await expect(page.getByRole("button", { name: "Copy for Claude" })).toBeEnabled();
      await page.getByRole("button", { name: "About me", exact: true }).click();
    }
    await page.getByRole("button", { name: /^Goals/ }).click();
    const group = page.getByRole("group", { name: "Goals" });
    const chosen = group.locator('button[aria-pressed="true"], label');
    await expect(chosen).toHaveCount(9);
    await page.waitForTimeout(600);
    const colors = await chosen.evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
    expect(new Set(colors).size, colors.join(" ")).toBe(9);
  });
}
