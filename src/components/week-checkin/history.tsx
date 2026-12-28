"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { TASTES, byTaste, type Dish, type RecipeList, type MadeMeal, type Taste, type WheelRecipe } from "@/lib/plan/checkin";
import { PERIOD_COLOR, PLAN_PERIODS, type PlanPeriod } from "@/lib/plan/types";
import { MealBody } from "./made-card";
import { SwipeCard } from "./swipe-card";

const EMPTY: Record<Taste, string> = {
  All: "Meals you mark made show up here.",
  New: "Recipes you made and added in the last month show up here.",
};

/** The card's colour. A lunch and dinner recipe takes dinner's. */
export const wheelPeriod = (r: WheelRecipe): PlanPeriod => (r.periods.includes("main") ? "dinner" : (PLAN_PERIODS.find((p) => r.periods.includes(p)) ?? "dinner"));

/**
 * Every recipe she has: what she made, newest first, then the rest of her wheel. Ellie, Dec 27: only All and New, no meal,
 * date or count on a card, swipe right to delete and left to edit the rating.
 */
export function History({ list: { made, others, hidden }, onEdit, onOpen, onDelete, onPutBack }: {
  list: RecipeList;
  onEdit(m: MadeMeal): void;
  /** A dish that was made, or a recipe that is only on the wheel. */
  onOpen(r: MadeMeal | WheelRecipe): void;
  onDelete(title: string): void;
  onPutBack(): void;
}) {
  const [taste, setTaste] = useState<Taste>("All");
  const dishes = byTaste(made, taste);
  const rest = taste === "All" ? others : [];
  const remove = (title: string) => ({ label: "Delete", danger: true, onPress: () => onDelete(title) });
  const card = "py-3 pr-3 pl-4";
  return (
    <div data-history>
      <div role="group" aria-label="Show" className="mb-3 flex gap-2">
        {TASTES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === taste}
            onClick={() => setTaste(t)}
            className={clsx("min-h-11 flex-1 rounded-btn px-4 text-[15px] leading-5 font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ink", t === taste ? "bg-fig text-white" : "bg-white text-ink")}
          >
            {t}
          </button>
        ))}
      </div>
      {dishes.length + rest.length ? (
        <>
          <p className="mb-3 text-[13px] leading-5 text-secondary">Deleting hides it from Claude, not your wheel.</p>
          <ul className="flex flex-col gap-3">
            {dishes.map((d: Dish) => (
              <li key={d.id}>
                <SwipeCard clip label={d.title} openLabel={`Open ${d.title}`} color={PERIOD_COLOR[d.period]} start={remove(d.title)} end={{ label: "Edit", onPress: () => onEdit(d) }} className={card} onOpen={() => onOpen(d)}>
                  <MealBody meal={d} onRate={() => onEdit(d)} />
                </SwipeCard>
              </li>
            ))}
            {/* On the wheel, but not made from a plan yet, so there's no meal to rate. Tapping it opens the recipe. */}
            {rest.map((r) => (
              <li key={`wheel ${r.recipeId}`}>
                <SwipeCard clip label={r.title} openLabel={`Open ${r.title}`} color={PERIOD_COLOR[wheelPeriod(r)]} start={remove(r.title)} className={card} onOpen={() => onOpen(r)}>
                  <MealBody meal={{ ...r, period: wheelPeriod(r) }} rate={false} />
                </SwipeCard>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-[15px] leading-5 text-secondary">{EMPTY[taste]}</p>
      )}
      {hidden > 0 && (
        <button type="button" onClick={onPutBack} className="-ml-3 mt-1 min-h-11 rounded-btn px-3 text-[15px] leading-5 font-medium text-ink focus-visible:outline-2 focus-visible:outline-ink">
          Put back <span className="font-normal text-secondary">{hidden}</span>
        </button>
      )}
    </div>
  );
}
