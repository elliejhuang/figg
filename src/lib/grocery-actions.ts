"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { groceryItems } from "@/db/schema";
import { ownsGroceryList } from "@/lib/auth/me";

export type RestoredItem = {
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
  await db.insert(groceryItems).values({ listId, name, quantity, unit, checked, position, detail, isManual });
  revalidatePath("/groceries");
}
