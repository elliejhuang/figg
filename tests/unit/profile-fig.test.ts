import assert from "node:assert/strict";
import { test } from "node:test";
import { FIG_COLOR } from "../../src/lib/app-icon";
import { FIGG, FIG_PARTS, figColors, pageColor, readFig } from "../../src/lib/profile-fig";

test("a fig nobody has touched is the app icon's", () => {
  assert.deepEqual(readFig(null), FIGG);
  assert.deepEqual(figColors(FIGG), FIG_COLOR);
});

test("a saved fig comes back; what it doesn't know is Figg's own", () => {
  const mine = { skin: "green", inside: "pink", background: "sky", page: "lilac" } as const;
  assert.deepEqual(readFig(JSON.stringify(mine)), mine);
  // Saved while a photo could be shown instead.
  assert.deepEqual(readFig('{"skin":"blue","inside":"red","background":"rose","on":false}'), { ...FIGG, skin: "blue" });
  assert.deepEqual(readFig('{"skin":"toString","inside":7,"background":"sage","page":"constructor"}'), { ...FIGG, background: "sage" });
  for (const bad of ["", "null", "nope", "[]", "3"]) assert.deepEqual(readFig(bad), FIGG);
});

test("the page is the fig's background until it has a colour of its own", () => {
  assert.equal(pageColor(FIGG), FIG_PARTS.background.rose);
  assert.equal(pageColor({ ...FIGG, background: "sky" }), FIG_PARTS.background.sky);
  assert.equal(pageColor({ ...FIGG, background: "sky", page: "honey" }), FIG_PARTS.background.honey);
});
