/** When a mute ends, by the server's own clock. Runs only against the throwaway `recipes_d` database, like recipes-db.test.ts. */
import { mock, test } from "node:test";
import assert from "node:assert/strict";

const enabled = /recipes_d\b/.test(process.env.DATABASE_URL ?? "");

test("a mute is still on during her evening before, and over by the next afternoon", { skip: !enabled }, async () => {
  process.env.ACCOUNTS = "";
  const { db } = await import("@/db");
  const { sql } = await import("drizzle-orm");
  const { getVerdicts } = await import("@/lib/plan/server");
  await db.execute(sql`insert into people (id, can_invite, joined_at) values (1, true, now()) on conflict do nothing`);
  await db.execute(sql`delete from dish_verdicts where dish_key = 'clock soup'`);
  await db.execute(sql`insert into dish_verdicts (owner_id, dish_key, title, verdict, until) values (1, 'clock soup', 'Clock soup', 'no', '2027-01-29')`);
  const on = async (now: string) => {
    mock.timers.enable({ apis: ["Date"], now: new Date(now) });
    try {
      return (await getVerdicts()).some((v) => v.key === "clock soup");
    } finally {
      mock.timers.reset();
    }
  };
  assert.equal(await on("2027-01-29T03:30:00Z"), true, "10:30pm on Jan 28 in New York");
  assert.equal(await on("2027-01-29T18:00:00Z"), false);
  await db.execute(sql`delete from dish_verdicts where dish_key = 'clock soup'`);
});
