import { test } from "node:test";
import assert from "node:assert/strict";
import { swapDevice } from "@/lib/auth/device";
import { cleanCode, cleanEmail, cleanName, greetedName, inviteLink, inviteMessage } from "@/lib/auth/rules";

function phone(start: Record<string, string>) {
  const m = new Map(Object.entries(start));
  return { m, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

test("a friend signing in on your phone starts empty, and yours comes back", () => {
  const p = phone({ "recipe-box:week-checkin@1": "mine", "recipe-box:cook@1:4": "step 2", unrelated: "x" });
  assert.equal(swapDevice("1", p), false, "what was there before accounts is the first person's");
  assert.equal(p.m.get("recipe-box:week-checkin@1"), "mine");
  assert.equal(swapDevice("2", p), true);
  assert.equal(p.m.has("recipe-box:week-checkin@1"), false);
  p.m.set("recipe-box:week-checkin@1", "theirs");
  swapDevice("1", p);
  assert.equal(p.m.get("recipe-box:week-checkin@1"), "mine");
  assert.equal(p.m.get("recipe-box:cook@1:4"), "step 2");
  swapDevice("2", p);
  assert.equal(p.m.get("recipe-box:week-checkin@1"), "theirs");
  assert.equal(p.m.get("unrelated"), "x");
});

test("emails, codes and names as people type them", () => {
  assert.equal(cleanEmail(" Sam@Example.COM "), "sam@example.com");
  for (const bad of ["", "sam", "sam@", "a b@c.de", "a@b", "<a@b.co>", null]) assert.equal(cleanEmail(bad), null, String(bad));
  assert.equal(cleanCode("123 456"), "123456");
  for (const bad of ["12345", "abcdef", ""]) assert.equal(cleanCode(bad), null);
  assert.equal(cleanName("  Sam   Lee "), "Sam Lee");
  assert.equal(cleanName("   "), null);
});

test("an invite's link says hi by name, and only ever a name", () => {
  const hash = (name: string) => new URL(inviteLink("https://figg.test", name)).hash;
  for (const name of ["Ana", "Ana María O’Neil", "José & Sam", "小明"]) assert.equal(greetedName(hash(name)), name);
  assert.equal(inviteLink("https://figg.test", null), "https://figg.test");
  for (const nobody of ["", "#", "#hi=", "#hi=%20", "#hi=%E0%A4%A", "#other=Ana"]) assert.ok(!greetedName(nobody), nobody);
  assert.match(inviteMessage("https://figg.test", "ana@example.com", "Ana"), /^Hi Ana, come cook with me/);
  assert.match(inviteMessage("https://figg.test", "ana@example.com"), /^Come cook with me/);
});
