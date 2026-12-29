/** Ellie, Dec 29: "if it's, for example, bell peppers, it shouldn't show in grams, it should show in like the buyable amount." */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buyable, renamed, splitGrocery } from "../../src/lib/buyable";

const says = (name: string, detail = "Produce") => {
  const b = buyable({ name, quantity: null, unit: null, detail });
  return `${b.name} | ${b.amount}`;
};

test("whole produce is counted, never short by more than a little", () => {
  assert.equal(says("red bell pepper, 660 g"), "red bell pepper | 5");
  assert.equal(says("sweet potato, raw, 1520 g"), "sweet potato | 8");
  assert.equal(says("banana, 280 g"), "banana | 3");
  assert.equal(says("avocado, 120 g"), "avocado | 1");
  assert.equal(says("broccoli florets, 1000 g"), "broccoli | 3 heads");
  assert.equal(says("garlic, 18 g"), "garlic | 1 head");
});

test("Claude's own count beats a typical weight", () => {
  assert.equal(says("sweet potatoes, 860 g (about 4)"), "sweet potatoes | 4");
  assert.equal(says("lemons (for juice), 40 ml juice (about 1 lemon)"), "lemons (for juice) | 1");
});

test("packaged food is in packages, with the size when it matters", () => {
  assert.equal(says("baby spinach, 360 g"), "baby spinach | 1 tub (16 oz)");
  assert.equal(says("nonfat cottage cheese, 2130 g"), "nonfat cottage cheese | 3 tubs (24 oz)");
  assert.equal(says("large eggs, 2"), "large eggs | 1 dozen");
  assert.equal(says("Sola plain bagel, 170 g (2 bagels)"), "Sola plain bagel | 1 pack");
  assert.equal(says("mixed berries, frozen, 980 g", "Frozen"), "mixed berries, frozen | 1 bag (48 oz)");
  assert.equal(says("peanut butter, 80 g"), "peanut butter | 1 jar");
  assert.equal(says("chicken broth, 900 ml"), "chicken broth | 1 carton (32 oz)");
});

test("meat is by the pound", () => {
  assert.equal(says("93% lean ground beef, raw, 1172 g"), "93% lean ground beef | 2½ lb");
  assert.equal(says("chicken breast, 1.2 kg"), "chicken breast | 3 lb");
  assert.equal(says("low-sodium deli turkey breast, 180 g"), "low-sodium deli turkey breast | ½ lb");
});

test("cooked rice is bought dry", () => {
  assert.equal(says("white rice, cooked, 470 g cooked (about 170 g dry)"), "white rice | 1 bag");
  assert.equal(says("jasmine rice (cooked weight), 1500 g"), "jasmine rice | 1 bag (2 lb)");
});

test("what's already written the way it's bought stays", () => {
  for (const s of ["broccoli, 3 heads", "cottage cheese, 5 tubs (16 oz)", "eggs, 1 dozen", "red bell peppers, 5", "Oikos Pro yogurt cups (150 g), 4 cups", "cherry tomatoes, 1 pint"]) {
    assert.equal(says(s), s.replace(/, (?=\d)/, " | "));
  }
});

test("a food it doesn't know is by weight, and a line with no amount is left alone", () => {
  assert.equal(says("dragonfruit, 400 g"), "dragonfruit | 1 lb");
  assert.equal(says("milk, 2%"), "milk, 2% | ");
  assert.equal(says("plain Greek yogurt, 2%, 1.2 kg"), "plain Greek yogurt, 2% | 2 tubs (32 oz)");
});

test("renaming keeps the amount, unless a new one is typed", () => {
  const item = { name: "red bell pepper, 660 g", quantity: null };
  assert.equal(renamed(item, "yellow bell pepper"), "yellow bell pepper, 660 g");
  assert.equal(renamed(item, "bell pepper, 3"), "bell pepper, 3");
  assert.deepEqual(splitGrocery("bell pepper, 3"), { name: "bell pepper", amount: "3" });
});
