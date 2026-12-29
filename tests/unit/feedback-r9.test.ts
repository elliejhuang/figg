/** Round 9, leftover (Ellie OK'd "Fix small leftover bugs, like '1 14-oz can'"): a can's size is not part of how many cans. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { joinAmount, splitAmount } from "../../src/lib/parse-ingredient";

test("R9-u1 a package size stays with the food, not the amount", () => {
  for (const [line, amount, rest] of [
    ["1 14-oz can coconut milk", "1", "14-oz can coconut milk"],
    ["1 14 oz can coconut milk", "1", "14 oz can coconut milk"],
    ["2 14.5-ounce cans diced tomatoes", "2", "14.5-ounce cans diced tomatoes"],
    ["1 400g tin chickpeas", "1", "400g tin chickpeas"],
  ]) {
    assert.deepEqual(splitAmount(line), { amount, rest }, line);
    assert.equal(joinAmount(amount, rest), line);
  }
});

test("R9-u2 mixed numbers, ranges and plain amounts still read whole", () => {
  for (const [line, amount, rest] of [
    ["1 1/2 cups rice", "1 1/2 cups", "rice"],
    ["1 ½ cups rice", "1 ½ cups", "rice"],
    ["2 1/2-3 lbs beef", "2 1/2-3 lbs", "beef"],
    ["1-2 teaspoons salt", "1-2 teaspoons", "salt"],
    ["100 g oats", "100 g", "oats"],
    ["2 eggs", "2", "eggs"],
    ["7up", "", "7up"],
    ["salt", "", "salt"],
  ]) assert.deepEqual(splitAmount(line), { amount, rest }, line);
});

test("R9-u3 a fraction written straight after the number is part of the amount", () => {
  assert.deepEqual(splitAmount("1½ cups rice"), { amount: "1½ cups", rest: "rice" });
});
