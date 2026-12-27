"use server";

import { and, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { groceryItems } from "@/db/schema";
import { groceryListsOf, me } from "@/lib/auth/me";

/** Ticks (or unticks) grocery rows from voice: "I got eggs and spinach". */
export async function checkGroceries(ids: number[], checked: boolean) {
  const clean = ids.filter((n) => Number.isInteger(n));
  if (!clean.length) return;
  await db.update(groceryItems).set({ checked }).where(and(inArray(groceryItems.id, clean), inArray(groceryItems.listId, groceryListsOf(await me()))));
  revalidatePath("/groceries");
}
