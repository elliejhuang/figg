import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Undo puts a row back under the number it had, so asking twice (the first answer got lost) can't make two of it. The number
 * comes from the browser, so it only counts if the table has already handed it out: a made-up one would trip a later row.
 */
export async function issuedId(table: "ingredients" | "grocery_items", id: unknown): Promise<number | null> {
  if (!Number.isInteger(id) || (id as number) < 1) return null;
  const [row] = await db.execute<{ last: string | null }>(sql`select pg_sequence_last_value(pg_get_serial_sequence(${table}, 'id')::regclass) as last`);
  return (id as number) <= Number(row?.last ?? 0) ? (id as number) : null;
}
