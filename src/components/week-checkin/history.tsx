"use client";

import { useRef, useState } from "react";
import { clsx } from "clsx";
import { useSlidingPill } from "@/lib/motion/use-sliding-pill";
import type { Dish, RecipeList, MadeMeal, WheelRecipe } from "@/lib/plan/checkin";
import { PERIOD_COLOR, PLAN_PERIODS, type PlanPeriod } from "@/lib/plan/types";
import { MealBody } from "./made-card";
import { SwipeCard } from "./swipe-card";

const SHOWS = ["All", "Recipes I’ve made"] as const;
type Shows = (typeof SHOWS)[number];

/** The card's colour. A lunch and dinner recipe takes dinner's. */
export const wheelPeriod = (r: WheelRecipe): PlanPeriod => (r.periods.includes("main") ? "dinner" : (PLAN_PERIODS.find((p) => r.periods.includes(p)) ?? "dinner"));

/**
 * Every recipe she has: what she made, newest first, then the rest of her wheel. Ellie, Dec 27: no meal, date or count on a
 * card, swipe right to delete and left to edit the rating; All or only what she made, on one connected toggle like Make and History.
 */
export function History({ list: { made, others, hidden }, onEdit, onOpen, onDelete, onPutBack }: {
  list: RecipeList;
  onEdit(m: MadeMeal): void;
  /** A dish that was made, or a recipe that is only on the wheel. */
  onOpen(r: MadeMeal | WheelRecipe): void;
  onDelete(title: string): void;
  onPutBack(): void;
}) {
  const [shows, setShows] = useState<Shows>("All");
  const track = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLSpanElement>(null);
  useSlidingPill(track, slider, shows);
  const rest = shows === "All" ? others : [];
  const remove = (title: string) => ({ label: "Delete", danger: true, onPress: () => onDelete(title) });
  const card = "py-3 pr-3 pl-4";
  return (
    <div data-history>
      <p className="mb-3 text-[13px] leading-5 text-secondary">Deleting hides it from Claude, not your wheel.</p>
      <div ref={track} role="group" aria-label="Show" className="relative isolate mb-3 flex rounded-btn bg-lilac px-[3px]">
        <span ref={slider} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />
        {SHOWS.map((s) => (
          // Halves, unless the words need more. The whole 44px takes the tap; the white part sits 3px inside it.
          <button key={s} type="button" aria-pressed={s === shows} onClick={() => setShows(s)} className="relative flex h-11 min-w-max flex-1 items-center rounded-btn text-[15px] leading-5 font-medium whitespace-nowrap focus-visible:outline-ink">
            <span data-pill={s} className={clsx("flex h-[38px] flex-1 items-center justify-center rounded-[11px] px-3 transition-colors duration-150", s === shows ? "bg-white text-ink" : "text-fig")}>{s}</span>
          </button>
        ))}
      </div>
      {made.length + rest.length ? (
        <ul className="flex flex-col gap-3">
          {made.map((d: Dish) => (
            <li key={d.id}>
              <SwipeCard clip label={d.title} openLabel={`Open ${d.title}`} color={PERIOD_COLOR[d.period]} start={remove(d.title)} end={{ label: "Edit", onPress: () => onEdit(d) }} className={card} onOpen={() => onOpen(d)}>
                <MealBody meal={d} />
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
      ) : (
        <p className="text-[15px] leading-5 text-secondary">Meals you mark made show up here.</p>
      )}
      {hidden > 0 && (
        <button type="button" onClick={onPutBack} className="-ml-3 mt-1 min-h-11 rounded-btn px-3 text-[15px] leading-5 font-medium text-ink focus-visible:outline-2 focus-visible:outline-ink">
          Put back <span className="font-normal text-secondary">{hidden}</span>
        </button>
      )}
    </div>
  );
}
