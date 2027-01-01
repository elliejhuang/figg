"use client";

import type { ReactNode } from "react";
import { clsx } from "clsx";
import { FigPhoto } from "../fig";
import { Plate } from "../plate";
import { RecipeImage } from "../recipe-image";
import { plateFor } from "@/lib/plates";
import { PERIOD_COLOR, PERIOD_LABEL } from "@/lib/plan/types";
import type { MadeMeal, MissedMeal } from "@/lib/plan/checkin";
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
 * What a recipe's card says: its photo on its plate, or the fig until there is one, then the name, her note and the stars in one
 * column, so every card lines up (Ellie, Dec 27: "the ones that don't have an image, we should put the fill in fig image").
 */
export function MealBody({ meal, rate = true, often }: {
  meal: Pick<MadeMeal, "title" | "period" | "photoUrl" | "imageUrl" | "recipeId" | "plate" | "crop"> & Partial<Pick<MadeMeal, "note" | "rating">>;
  /** False for a recipe with no meal to rate. */
  rate?: boolean;
  /** "Made 4×", beside the stars. */
  often?: string;
}) {
  const src = meal.photoUrl ?? meal.imageUrl;
  return (
    <>
      <span aria-hidden className="pointer-events-none relative isolate size-16 shrink-0 overflow-hidden rounded-full">
        <Plate name={plateFor({ id: meal.recipeId ?? 0, plate: meal.plate })}>{src ? <RecipeImage src={src} sizes="64px" draggable={false} crop={meal.crop} /> : <FigPhoto />}</Plate>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{meal.title}</span>
        {/* Her own note, since it goes to Claude with the rating. */}
        {meal.note && <span className="line-clamp-2 text-[13px] leading-5 text-fig">“{meal.note}”</span>}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] leading-5 text-fig">
          {meal.rating ? <Stars rating={meal.rating} /> : rate && <span className="font-medium">Rate</span>}
          {often && <span data-often>{often}</span>}
        </span>
      </span>
    </>
  );
}

/** Says a meal wasn't made, wherever one is listed. Quiet, since its card is gray already (Ellie, Dec 31: "skipped label can be more subtle"). */
export const NotMade = ({ swapped }: { swapped: boolean }) => <span className="shrink-0 text-[13px] leading-5 text-secondary">{swapped ? "Swapped" : "Skipped"}</span>;

/** One skipped or swapped meal of last week: gray where a made one has its meal's color. Tap it for the recipe. */
export function MissedCard({ meal, times = 1, foot, onOpen }: { meal: MissedMeal; /** How many times that week. */ times?: number; foot?: ReactNode; onOpen(): void }) {
  const src = meal.photoUrl ?? meal.imageUrl;
  return (
    <article data-missed aria-label={`${PERIOD_LABEL[meal.period]}: ${meal.title}`} className="relative flex flex-wrap items-center gap-3 rounded-xl bg-card p-3">
      <span aria-hidden className="relative isolate size-16 shrink-0 overflow-hidden rounded-full opacity-60 grayscale">
        <Plate name={plateFor({ id: meal.recipeId ?? 0, plate: meal.plate })}>{src ? <RecipeImage src={src} sizes="64px" draggable={false} crop={meal.crop} /> : <FigPhoto />}</Plate>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{meal.title}</span>
        <span className="mt-0.5 flex items-center gap-1">
          <NotMade swapped={!!meal.swappedFor} />
          {times > 1 && <span data-often className="shrink-0 text-[13px] leading-5 text-secondary">{times}×</span>}
          {meal.why && <span className="min-w-0 truncate text-[13px] leading-5 text-secondary">· {meal.why}</span>}
          {meal.swappedFor && <span className="min-w-0 truncate text-[13px] leading-5 text-secondary">for {meal.swappedFor}</span>}
        </span>
      </span>
      <button type="button" aria-label={`Open ${meal.title}`} onClick={onOpen} className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-ink" />
      {foot}
    </article>
  );
}

/**
 * One made meal as a compact card in the front page's colours. Tap it for the recipe, which has the rating in it. Swipe it
 * left, like an iOS list row, to leave it out.
 */
export function MadeCard({ meal, often, foot, onOpen, onRemove }: { meal: MadeMeal; often?: string; foot?: ReactNode; onOpen(): void; onRemove(): void }) {
  return (
    <SwipeCard
      label={`${PERIOD_LABEL[meal.period]}: ${meal.title}`}
      openLabel={`Open ${meal.title}`}
      color={PERIOD_COLOR[meal.period]}
      end={{ label: "Remove", danger: true, onPress: onRemove }}
      className="p-3"
      foot={foot}
      onOpen={onOpen}
    >
      {/* Ellie, Dec 27: not which meal it was or how long it took, "we just need the item". */}
      <MealBody meal={meal} often={often} />
    </SwipeCard>
  );
}
