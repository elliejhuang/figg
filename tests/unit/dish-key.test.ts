import { test } from "node:test";
import assert from "node:assert/strict";
import { dishKey } from "@/lib/dish-key";

test("the same dish written another way has one key", () => {
  const key = dishKey("Korean-style beef and rice bowl");
  for (const t of ["  korean style  Beef & rice bowls ", "Korean-Style Beef, and Rice Bowl", "KOREAN STYLE BEEF AND RICE BOWL."]) assert.equal(dishKey(t), key, t);
  assert.equal(dishKey("Crème brûlée"), dishKey("Creme brulee"));
  assert.equal(dishKey("Shepherd's pie"), dishKey("Shepherd’s pie"));
});

test("a different dish keeps its own key", () => {
  const all = ["Burger with sweet potato wedges", "Turkey burger with sweet potato wedges", "Oikos Pro berry crunch cup", "Oikos Pro banana oat cup", "Leftover beef skillet", "Beef skillet", "Beef skillet with extra broccoli", "麻婆豆腐", "担担面"];
  assert.equal(new Set(all.map(dishKey)).size, all.length);
  assert.notEqual(dishKey("🍕"), "");
});
