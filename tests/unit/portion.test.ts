import assert from "node:assert/strict";
import { test } from "node:test";
import { forServings, portion, share, shownFor, unportion } from "@/lib/portion";

test("a line for one serving, in the words it was written in", () => {
  const cases: [string, number, string][] = [
    ["360 g 93% lean ground beef, raw", 3, "120 g 93% lean ground beef, raw"],
    ["171 g English muffin (3 muffins)", 3, "57 g English muffin (1 muffin)"],
    ["10 ml olive oil (2 tsp)", 2, "5 ml olive oil (1 tsp)"],
    ["100 g quinoa", 3, "33 g quinoa"],
    ["2 whole wheat pitas", 2, "1 whole wheat pita"],
    ["2 eggs, beaten", 2, "1 egg, beaten"],
    ["1 large egg", 2, "½ large egg"],
    ["4 eggs", 2, "2 eggs"],
    ["1 1/2 cups rice", 2, "¾ cup rice"],
    ["2 cups flour (240 g)", 2, "1 cup flour (120 g)"],
    ["2 roasted seaweed snack packs (5 g each), crumbled", 2, "1 roasted seaweed snack pack (5 g each), crumbled"],
    ["2 (14 oz) cans tomatoes", 2, "1 (14 oz) cans tomatoes"],
    ["2 cloves garlic", 2, "1 clove garlic"],
    ["2 tbsp molasses", 2, "1 tbsp molasses"],
    ["2-3 cloves garlic", 2, "1-1½ cloves garlic"],
    ["salt, to taste", 3, "salt, to taste"],
  ];
  for (const [line, makes, want] of cases) assert.equal(portion(line, 1 / makes), want);
  assert.equal(portion("1.5 cups rice", 1), "1.5 cups rice");
});

test("an edit goes back to the whole recipe, and what wasn't touched stays as written", () => {
  const saved = "100 g quinoa (1/2 cup)";
  assert.equal(portion(saved, 1 / 3), "33 g quinoa (0.17 cup)");
  assert.equal(unportion("33 g quinoa (0.17 cup)", saved, 1 / 3), saved);
  assert.equal(unportion("33 g red quinoa", saved, 1 / 3), "100 g red quinoa");
  assert.equal(unportion("50 g quinoa (0.17 cup)", saved, 1 / 3), "150 g quinoa (1/2 cup)");
  assert.equal(unportion("1 egg", "", 1 / 2), "2 egg");
});

test("up to four is shown for one; a bigger batch is shown whole", () => {
  assert.deepEqual([1, 2, 4, 9].map(shownFor), [1, 1, 1, 9]);
  assert.deepEqual([1, 2, 4, 9].map(share), [1, 0.5, 0.25, 1]);
  assert.deepEqual([1, 3, 9].map(forServings), ["For 1 serving", "For 1 serving · recipe makes 3", "For all 9 servings"]);
});
