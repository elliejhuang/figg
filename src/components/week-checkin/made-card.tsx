"use client";

import { clsx } from "clsx";
import { FigPhoto } from "../fig";
import { FoodIcon } from "../food-icons";
import { Plate } from "../plate";
import { RecipeImage } from "../recipe-image";
import { plateFor } from "@/lib/plates";
import { PERIOD_COLOR, PERIOD_LABEL } from "@/lib/plan/types";
import type { MadeMeal } from "@/lib/plan/checkin";
import { SwipeCard } from "./swipe-card";

export function Stars({ rating, small }: { rating: number; small?: boolean }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className={clsx("flex shrink-0 text-fig", small ? "gap-px" : "gap-0.5")}>
      {[1, 2, 3, 4, 5].map((i) => (
        /* A 2px stroke with round joins softens the points; the wider viewBox keeps the drawn size. */
        <svg key={i} viewBox="-1 -1 26 26" aria-hidden className={clsx(small ? "size-3" : "size-3.5", i > rating && "opacity-25")} fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
          <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z" />
        </svg>
      ))}
    </span>
  );
}

/**
 * What a recipe's card says: its photo on its plate, or the fig until there is one, then the name, its facts and the stars in one
 * column, so every card lines up (Ellie, Dec 27: "the ones that don't have an image, we should put the fill in fig image").
 */
export function MealBody({ meal, facts = [], rate = true }: {
  meal: Pick<MadeMeal, "title" | "period" | "photoUrl" | "imageUrl" | "recipeId" | "plate" | "crop"> & Partial<Pick<MadeMeal, "note" | "rating">>;
  facts?: (string | false | null)[];
  /** False for a recipe with no meal to rate. */
  rate?: boolean;
}) {
  const src = meal.photoUrl ?? meal.imageUrl;
  return (
    <>
      <span aria-hidden className="pointer-events-none relative isolate size-16 shrink-0 overflow-hidden rounded-full">
        <Plate name={plateFor({ id: meal.recipeId ?? 0, plate: meal.plate })}>{src ? <RecipeImage src={src} sizes="64px" draggable={false} crop={meal.crop} /> : <FigPhoto />}</Plate>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{meal.title}</span>
        {facts.length > 0 && <span className="flex items-start gap-1.5 text-[13px] leading-5 text-fig">
          <FoodIcon name={meal.period} size={20} className="-ml-0.5 shrink-0" />
          {/* With no room for them all, the line breaks between two facts, never inside one. */}
          <span>
            {facts.filter(Boolean).map((f, i, all) => (
              <span key={i}>
                {i > 0 && " "}
                <span className="whitespace-nowrap">{f}{i < all.length - 1 && " ·"}</span>
              </span>
            ))}
          </span>
        </span>}
        {/* Her own note, since it goes to Claude with the rating. */}
        {meal.note && <span className="line-clamp-2 text-[13px] leading-5 text-fig">“{meal.note}”</span>}
        {meal.rating ? <span className="mt-1 flex"><Stars rating={meal.rating} /></span> : rate && <span className="mt-0.5 block text-[13px] leading-5 font-medium text-fig">Rate</span>}
      </span>
    </>
  );
}

/**
 * One made meal as a compact card in the front page's colours. Tap it to change its rating or photo. Swipe it left, like an
 * iOS list row, to leave it out.
 */
export function MadeCard({ meal, onOpen, onRemove }: { meal: MadeMeal; onOpen(): void; onRemove(): void }) {
  return (
    <SwipeCard
      label={`${PERIOD_LABEL[meal.period]}: ${meal.title}`}
      openLabel={`Edit ${meal.title}`}
      color={PERIOD_COLOR[meal.period]}
      end={{ label: "Remove", danger: true, onPress: onRemove }}
      className="py-3 pr-5 pl-4"
      onOpen={onOpen}
    >
      <MealBody meal={meal} facts={[PERIOD_LABEL[meal.period], meal.minutes ? `${meal.minutes} min` : null]} />
    </SwipeCard>
  );
}
