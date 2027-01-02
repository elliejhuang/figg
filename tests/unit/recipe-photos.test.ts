import { test } from "node:test";
import assert from "node:assert/strict";
import { platePhotos } from "@/lib/recipe-photos";

const shot = (url: string, position: number, more: { isCover?: boolean; planMealId?: number; at?: string } = {}) => ({ url, position, isCover: !!more.isCover, planMealId: more.planMealId ?? null, createdAt: new Date(`2026-12-2${more.at ?? "0T10:00:00"}Z`) });

test("the main photo first, then the ones added since, in order", () => {
  assert.deepEqual(platePhotos([shot("c", 2), shot("a", 0, { isCover: true }), shot("b", 1)], null), ["a", "b", "c"]);
});
test("a photo she replaced, and one of a single meal, stay out", () => {
  assert.deepEqual(platePhotos([shot("old", -1), shot("a", 0, { isCover: true }), shot("tuesday", 1, { planMealId: 7 }), shot("b", 2)], null), ["a", "b"]);
  assert.deepEqual(platePhotos([shot("old", 0), shot("a", 1, { isCover: true })], null), ["a"]);
});
test("a meal's photo can be the main one", () => {
  assert.deepEqual(platePhotos([shot("tuesday", 0, { isCover: true, planMealId: 7 }), shot("b", 1, { at: "1T10:00:00" })], null), ["tuesday", "b"]);
});
test("the copy once saved seconds after a meal's photo stays out; photos added together to a recipe all show", () => {
  assert.deepEqual(platePhotos([shot("tuesday", 0, { isCover: true, planMealId: 7 }), shot("copy", 1, { at: "0T10:00:20" })], null), ["tuesday"]);
  assert.deepEqual(platePhotos([shot("a", 0, { isCover: true }), shot("b", 1, { at: "0T10:00:02" })], null), ["a", "b"]);
});
test("none marked as main: the first is", () => assert.deepEqual(platePhotos([shot("b", 4), shot("a", 3)], null), ["a", "b"]));
test("no photos: the link's picture, or nothing", () => {
  assert.deepEqual(platePhotos([], "link"), ["link"]);
  assert.deepEqual(platePhotos([], null), []);
});
test("the same picture twice shows once", () => assert.deepEqual(platePhotos([shot("a", 0, { isCover: true }), shot("a", 1)], null), ["a"]));
