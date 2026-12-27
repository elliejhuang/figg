"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { TASTES, byTaste, recipeList, type Dish, type HistoryMeal, type MadeMeal, type Taste, type WheelRecipe } from "@/lib/plan/checkin";
import { PERIOD_COLOR, PERIOD_LABEL, PLAN_PERIODS, type PlanPeriod } from "@/lib/plan/types";
import { mealsList } from "@/lib/meal-periods";
import { MealBody } from "./made-card";

const EMPTY: Record<Taste, string> = {
  All: "Meals you mark made show up here.",
  New: "Recipes you made and added in the last month show up here.",
  Liked: "Meals you rate 4 or 5 stars show up here.",
  "Didn’t like": "Meals you rate 1 or 2 stars show up here.",
};
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const card = "flex min-h-[76px] w-full items-center gap-3 rounded-[20px] py-3 pr-3 pl-4 text-left text-ink focus-visible:outline-2 focus-visible:outline-ink";

function DishCard({ dish, onEdit }: { dish: Dish; onEdit(): void }) {
  return (
    <button type="button" data-card onClick={onEdit} className={card} style={{ backgroundColor: PERIOD_COLOR[dish.period] }}>
      <MealBody meal={dish} facts={[PERIOD_LABEL[dish.period], day(dish.lastMade), dish.times > 1 && `${dish.times} times`]} />
    </button>
  );
}

/** The card's colour and icon. A lunch and dinner recipe takes dinner's. */
export const wheelPeriod = (r: WheelRecipe): PlanPeriod => (r.periods.includes("main") ? "dinner" : (PLAN_PERIODS.find((p) => r.periods.includes(p)) ?? "dinner"));

/** On the wheel, but not made from a plan yet, so there's no meal to rate. Tap it for the recipe. */
function WheelCard({ recipe, onOpen }: { recipe: WheelRecipe; onOpen(): void }) {
  const period = wheelPeriod(recipe);
  return (
    <button type="button" data-card onClick={onOpen} className={card} style={{ backgroundColor: PERIOD_COLOR[period] }}>
      <MealBody meal={{ ...recipe, period }} facts={[...mealsList(recipe.periods), recipe.lastMade && day(recipe.lastMade)]} rate={false} />
    </button>
  );
}

/** Every recipe she has: what she made, newest first, then the rest of her wheel. New, liked and disliked ones are a tap away. */
export function History({ history, wheel, onEdit, onOpen }: { history: HistoryMeal[]; wheel: WheelRecipe[]; onEdit(m: MadeMeal): void; onOpen(r: WheelRecipe): void }) {
  const [taste, setTaste] = useState<Taste>("All");
  const { made, others } = recipeList(history, wheel);
  const list = byTaste(made, taste);
  const rest = taste === "All" ? others : [];
  return (
    <div data-history>
      <div role="group" aria-label="Show" className="mb-3 flex flex-wrap gap-2">
        {TASTES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === taste}
            onClick={() => setTaste(t)}
            className={clsx("min-h-11 rounded-btn px-3 text-[15px] leading-5 font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ink", t === taste ? "bg-fig text-white" : "bg-white text-ink")}
          >
            {t}
          </button>
        ))}
      </div>
      {list.length + rest.length ? (
        <ul className="flex flex-col gap-3">
          {list.map((d) => (
            <li key={d.id}>
              <DishCard dish={d} onEdit={() => onEdit(d)} />
            </li>
          ))}
          {rest.map((r) => (
            <li key={`wheel ${r.recipeId}`}>
              <WheelCard recipe={r} onOpen={() => onOpen(r)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] leading-5 text-secondary">{EMPTY[taste]}</p>
      )}
    </div>
  );
}
