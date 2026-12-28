import { getLearnedFoods } from "@/lib/queries";
import { dealPlate } from "@/lib/plates";
import { photosEnabled } from "@/lib/supabase";
import { NewRecipe } from "./new-recipe";

export const dynamic = "force-dynamic";

export default async function NewRecipePage() {
  return <NewRecipe uploadsEnabled={photosEnabled()} learnedFoods={await getLearnedFoods()} plate={dealPlate()} />;
}
