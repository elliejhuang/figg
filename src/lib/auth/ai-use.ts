import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiUse } from "@/db/schema";
import { accountsOn, FIRST_PERSON, meOrNull } from "./me";
import { MONTHLY, type AiKind } from "./rules";

/** Counts one use of Claude, and says whether there was one left this month. The first person, who pays, has no limit. */
export async function spendClaude(kind: AiKind, now = new Date()): Promise<boolean> {
  if (!accountsOn()) return true;
  const personId = await meOrNull();
  if (personId === null) return false;
  if (personId === FIRST_PERSON) return true;
  const month = now.toISOString().slice(0, 7);
  await db.insert(aiUse).values({ personId, month, kind }).onConflictDoNothing();
  const [left] = await db
    .update(aiUse)
    .set({ count: sql`${aiUse.count} + 1` })
    .where(and(eq(aiUse.personId, personId), eq(aiUse.month, month), eq(aiUse.kind, kind), sql`${aiUse.count} < ${MONTHLY[kind]}`))
    .returning({ count: aiUse.count });
  return !!left;
}
