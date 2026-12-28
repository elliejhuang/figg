import assert from "node:assert/strict";
import { test } from "node:test";
import { FIG_COLOR } from "../../src/lib/app-icon";
import { FIGG, figColors, readFig } from "../../src/lib/profile-fig";

test("a fig nobody has touched is the app icon's", () => {
  assert.deepEqual(readFig(null), FIGG);
  assert.deepEqual(figColors(FIGG), FIG_COLOR);
});

test("a saved fig comes back; what it doesn't know is Figg's own", () => {
  const mine = { skin: "green", inside: "pink", background: "sky", on: true } as const;
  assert.deepEqual(readFig(JSON.stringify(mine)), mine);
  assert.deepEqual(readFig('{"skin":"toString","inside":7,"background":"sage","on":"yes"}'), { ...FIGG, background: "sage" });
  for (const bad of ["", "null", "nope", "[]", "3"]) assert.deepEqual(readFig(bad), FIGG);
});
