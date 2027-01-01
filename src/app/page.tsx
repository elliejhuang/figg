import { MealDeck } from "@/components/deck";
import { PlanReminder } from "@/components/deck/plan-next-week";
import { TopBar } from "@/components/deck/top-bar";
import { TodayView } from "@/components/today-view";
import { deckAgain, deckDone, deckPutBack, deckRestore, deckSkip, deckSwap, deckUnagain, deckUndo, deckWhy, rateMeal, saveToWheel, splitOut, undoSplit, judgeMeal } from "@/lib/plan/actions";
import { getCookedMeal, getDeckData, getRotationRecipeIds, hasMade, isOnWheel } from "@/lib/plan/server";
import { getMyFace } from "@/lib/friends/server";
import { dealPlate } from "@/lib/plates";
import { getLearnedFoods, listRecipes } from "@/lib/queries";
import { photosEnabled } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const DECK_ACTIONS = { done: deckDone, skip: deckSkip, why: deckWhy, swap: deckSwap, restore: deckRestore, putBack: deckPutBack, undo: deckUndo, again: deckAgain, unagain: deckUnagain, split: splitOut, unsplit: undoSplit, judge: judgeMeal };
const COOKED_ACTIONS = { rate: rateMeal, saveToWheel };

/**
 * Home. Meal plan is the deck; ?view=recipes is the wheel, which hides
 * recipes tagged `meal plan` unless they've been saved to the Rotation list.
 */
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; cooked?: string; add?: string }>;
}) {
  const { view, cooked, add } = await searchParams;

  if (view === "recipes") {
    const [rotation, face, made] = await Promise.all([getRotationRecipeIds(), getMyFace(), hasMade()]);
    const recipes = (await listRecipes()).filter((r) => isOnWheel(r, rotation));
    return (
      <>
        {/* Feedback r1: the h1 lives in the wheel view now ("Recipes for dinner"), so no title in the corner. */}
        {/* Feedback r1b: the "Add recipe" button moved onto the orbit as a + tile. */}
        <TodayView recipes={recipes} steps={face && { fig: !!face.fig, made }} adding={add === "1"} uploadsEnabled={photosEnabled()} learnedFoods={await getLearnedFoods()} plate={dealPlate()} />
      </>
    );
  }

  const deck = await getDeckData();
  if (!deck) {
    return (
      <div className="mx-auto max-w-md">
        <TopBar title="Plan" action="import" reminding />
        <PlanReminder when="first" />
      </div>
    );
  }

  const id = Number(cooked);
  const initialCooked = Number.isInteger(id) && id > 0 ? await getCookedMeal(id) : null;
  return (
    <MealDeck
      key={initialCooked?.mealId ?? "deck"}
      data={deck}
      actions={DECK_ACTIONS}
      cookedActions={COOKED_ACTIONS}
      initialCooked={initialCooked}
      importHref="/plan/import"
    />
  );
}
