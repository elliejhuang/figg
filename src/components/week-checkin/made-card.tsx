"use client";

import type { ReactNode } from "react";
import { clsx } from "clsx";
import { FigPhoto } from "../fig";
import { Plate } from "../plate";
import { RecipeImage } from "../recipe-image";
import { plateFor } from "@/lib/plates";
import { PERIOD_COLOR, PERIOD_LABEL, type Say } from "@/lib/plan/types";
import type { MadeMeal, MissedMeal } from "@/lib/plan/checkin";
import { SayButtons, saySwipes } from "./say-buttons";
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
export function MealBody({ meal, rate = true, often, off, why, line }: {
  meal: Pick<MadeMeal, "title" | "period" | "photoUrl" | "imageUrl" | "recipeId" | "plate" | "crop"> & Partial<Pick<MadeMeal, "note" | "rating">>;
  /** False for a recipe with no meal to rate. */
  rate?: boolean;
  /** "Made 4×", beside the stars. */
  often?: string;
  /** One Claude won't plan: its picture goes gray. */
  off?: boolean;
  /** Why it was deleted, as she picked it. */
  why?: string;
  /** Instead of the stars. */
  line?: ReactNode;
}) {
  const src = meal.photoUrl ?? meal.imageUrl;
  return (
    <>
      <span aria-hidden className={clsx("pointer-events-none relative isolate size-16 shrink-0 overflow-hidden rounded-full", off && "opacity-60 grayscale")}>
        <Plate name={plateFor({ id: meal.recipeId ?? 0, plate: meal.plate })}>{src ? <RecipeImage src={src} sizes="64px" draggable={false} crop={meal.crop} /> : <FigPhoto />}</Plate>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{meal.title}</span>
        {why && <span className="block text-[13px] leading-5 text-fig">{why}</span>}
        {/* Her own note, since it goes to Claude with the rating. */}
        {meal.note && <span className="line-clamp-2 text-[13px] leading-5 text-fig">“{meal.note}”</span>}
        {line ?? <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] leading-5 text-fig">
          {meal.rating ? <Stars rating={meal.rating} /> : rate && <span className="font-medium">Rate</span>}
          {often && <span data-often>{often}</span>}
        </span>}
      </span>
    </>
  );
}

/** Says a meal wasn't made, wherever one is listed. Quiet, since its card is gray already (Ellie, Dec 31: "skipped label can be more subtle"). */
export const NotMade = ({ swapped }: { swapped: boolean }) => <span className="shrink-0 text-[13px] leading-5 text-secondary">{swapped ? "Swapped" : "Skipped"}</span>;

/** What the three buttons on a card of Last week say, and a tap on one. */
type Saying = { say: Say | null; until?: string | null; onSay(say: Say): void };

/**
 * One of last week's meals. Tap it for the recipe. The three buttons say whether Claude should plan it again, and so does a
 * swipe left (Ellie, Jan 1: "the swiping should be these 3 actions as well").
 */
export function MadeCard({ meal, often, say, until, onSay, onOpen }: { meal: MadeMeal; often?: string; onOpen(): void } & Saying) {
  const off = say === "delete";
  return (
    <SwipeCard
      label={`${PERIOD_LABEL[meal.period]}: ${meal.title}`}
      openLabel={`Open ${meal.title}`}
      color={off ? "var(--color-card)" : PERIOD_COLOR[meal.period]}
      end={saySwipes(say, onSay)}
      className="p-3"
      foot={<SayButtons title={meal.title} now={say} until={until} onSay={onSay} />}
      onOpen={onOpen}
    >
      {/* Ellie, Dec 27: not which meal it was or how long it took, "we just need the item". */}
      <MealBody meal={meal} often={often} off={off} />
    </SwipeCard>
  );
}

/** One that was skipped or swapped: gray where a made one has its meal's color. */
export function MissedCard({ meal, times = 1, say, until, onSay, onOpen }: { meal: MissedMeal; /** How many times that week. */ times?: number; onOpen(): void } & Saying) {
  return (
    <SwipeCard missed label={`${PERIOD_LABEL[meal.period]}: ${meal.title}`} openLabel={`Open ${meal.title}`} color="var(--color-card)" end={saySwipes(say, onSay)} className="p-3" foot={<SayButtons title={meal.title} now={say} until={until} onSay={onSay} />} onOpen={onOpen}>
      <MealBody
        off
        meal={{ ...meal, photoUrl: meal.photoUrl ?? null }}
        line={
          <span className="mt-0.5 flex items-center gap-1">
            <NotMade swapped={!!meal.swappedFor} />
            {times > 1 && <span data-often className="shrink-0 text-[13px] leading-5 text-secondary">{times}×</span>}
            {meal.swappedFor && <span className="min-w-0 truncate text-[13px] leading-5 text-secondary">for {meal.swappedFor}</span>}
          </span>
        }
      />
    </SwipeCard>
  );
}
