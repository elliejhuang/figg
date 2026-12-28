import { MealGrid } from "@/components/profile/meal-grid";
import { accountsOn } from "@/lib/auth/me";
import { rateMeal, saveToWheel } from "@/lib/plan/actions";
import { getMadeMeals } from "@/lib/plan/server";

export const dynamic = "force-dynamic";

/** Her profile: every meal she has made, as a grid of plates. */
export default async function ProfilePage() {
  return <MealGrid meals={await getMadeMeals()} account={accountsOn()} actions={{ rate: rateMeal, saveToWheel }} />;
}
