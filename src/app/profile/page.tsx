import { MealGrid } from "@/components/profile/meal-grid";
import { myName } from "@/lib/auth/me";
import { rateMeal, saveToWheel } from "@/lib/plan/actions";
import { getMadeMeals } from "@/lib/plan/server";

export const dynamic = "force-dynamic";

/** Her profile: every meal she has made, as a grid of plates. */
export default async function ProfilePage() {
  const [meals, name] = await Promise.all([getMadeMeals(), myName()]);
  return <MealGrid meals={meals} name={name} actions={{ rate: rateMeal, saveToWheel }} />;
}
