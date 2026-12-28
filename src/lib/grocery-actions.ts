"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { groceryItems } from "@/db/schema";
import { ownsGroceryList } from "@/lib/auth/me";
import { issuedId } from "@/lib/issued-id";

export type RestoredItem = {
  /** The number it had. */
  id?: number;
  name: string;
  quantity: number | null;
  unit: string | null;
  checked: boolean;
  position: number;
  detail: string | null;
  isManual: boolean;
};

/** Puts back an item that was just deleted (the Undo on the delete toast). */
export async function restoreGroceryItem(listId: number, item: RestoredItem) {
  if (!(await ownsGroceryList(listId))) return;
  // Field by field: `item` comes from the browser, and a spread would let it name another list.
  const { name, quantity, unit, checked, position, detail, isManual } = item;
  const values = { listId, name, quantity, unit, checked, position, detail, isManual };
  const old = await issuedId("grocery_items", item.id);
  const [back] = old === null ? [] : await db.insert(groceryItems).values({ ...values, id: old }).onConflictDoNothing().returning({ id: groceryItems.id });
  // Not put back just now: it's here already, or its number is another list's.
  const [here] = back || old === null ? [back] : await db.select({ id: groceryItems.id }).from(groceryItems).where(and(eq(groceryItems.id, old), eq(groceryItems.listId, listId)));
  if (!here) await db.insert(groceryItems).values(values);
  revalidatePath("/groceries");
}
