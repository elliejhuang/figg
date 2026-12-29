import { MealGrid } from "@/components/profile/meal-grid";
import { KeepFace } from "@/components/profile-picture";
import { myName } from "@/lib/auth/me";
import { getMyFace } from "@/lib/friends/server";
import { rateMeal, saveToWheel } from "@/lib/plan/actions";
import { getMadeMeals } from "@/lib/plan/server";

export const dynamic = "force-dynamic";

/** Her profile: every meal she has made, as a grid of plates. */
export default async function ProfilePage() {
  const [meals, name, face] = await Promise.all([getMadeMeals(), myName(), getMyFace()]);
  return (
    <>
      {face && <KeepFace saved={face} />}
      <MealGrid meals={meals} name={name} actions={{ rate: rateMeal, saveToWheel }} />
    </>
  );
}
