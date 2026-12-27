"use client";

import { useRef, useState } from "react";
import { clsx } from "clsx";
import { FigPhoto } from "../fig";
import { FoodIcon } from "../food-icons";
import { Plate } from "../plate";
import { RecipeImage } from "../recipe-image";
import { plateFor } from "@/lib/plates";
import { PERIOD_COLOR, PERIOD_LABEL } from "@/lib/plan/types";
import type { MadeMeal } from "@/lib/plan/checkin";

const TILE = 88; // px: the Remove tile that waits at the trailing edge
const REVEAL = TILE + 8; // px the card slides: the tile and an 8px gap
const START = 10; // px of clear sideways travel before a swipe takes over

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
export function MealBody({ meal, facts, rate = true }: {
  meal: Pick<MadeMeal, "title" | "period" | "photoUrl" | "imageUrl" | "recipeId" | "plate" | "crop"> & Partial<Pick<MadeMeal, "note" | "rating">>;
  facts: (string | false | null)[];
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
        <span className="flex items-start gap-1.5 text-[13px] leading-5 text-fig">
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
        </span>
        {/* Her own note, since it goes to Claude with the rating. */}
        {meal.note && <span className="line-clamp-2 text-[13px] leading-5 text-fig">“{meal.note}”</span>}
        {meal.rating ? <span className="mt-1 flex"><Stars rating={meal.rating} /></span> : rate && <span className="mt-0.5 block text-[13px] leading-5 font-medium text-fig">Rate</span>}
      </span>
    </>
  );
}

/**
 * One made meal as a compact card in the front page's colours. Tap it to change its rating, note or photo. Swipe it left like an iOS list row:
 * the card slides and a red Remove tile stays put at the trailing edge. Delete or the left arrow opens it from the keyboard.
 */
export function MadeCard({ meal, onOpen, onRemove }: { meal: MadeMeal; onOpen(): void; onRemove(): void }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const g = useRef<{ id: number; sx: number; sy: number; base: number; on: boolean } | null>(null);
  const swiped = useRef(false); // the click that ends a swipe is not a tap
  const color = PERIOD_COLOR[meal.period];
  const open = x <= -REVEAL;
  const clamp = (v: number) => Math.max(-REVEAL * 1.25, Math.min(0, v));

  return (
    <article
      aria-label={`${PERIOD_LABEL[meal.period]}: ${meal.title}`}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Delete" || e.key === "Backspace" || e.key === "ArrowLeft") {
          e.preventDefault();
          setX(-REVEAL);
        }
        if (e.key === "Escape" || e.key === "ArrowRight") setX(0);
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        swiped.current = false;
        g.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, base: x, on: false };
      }}
      onPointerMove={(e) => {
        const s = g.current;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.sx;
        const dy = e.clientY - s.sy;
        if (!s.on) {
          if (Math.abs(dy) > START && Math.abs(dy) > Math.abs(dx)) return void (g.current = null); // a scroll: leave it
          if (Math.abs(dx) < START || Math.abs(dx) < Math.abs(dy) * 1.5) return;
          s.on = true;
          swiped.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }
        setX(clamp(s.base + dx));
      }}
      onPointerUp={(e) => {
        const s = g.current;
        g.current = null;
        if (!s?.on) return;
        setDragging(false);
        setX(clamp(s.base + e.clientX - s.sx) <= -REVEAL / 2 ? -REVEAL : 0);
      }}
      onPointerCancel={() => {
        g.current = null;
        setDragging(false);
        setX(open ? -REVEAL : 0);
      }}
      className="relative rounded-[24px] text-ink select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      // At rest the whole card is its colour; slid, the ground is clear so the gap beside Remove shows the page (it returns once the glide home ends).
      style={{ touchAction: "pan-y", backgroundColor: x < 0 ? "transparent" : color, transition: x < 0 ? "none" : "background-color 0s linear 260ms" }}
    >
      <button
        type="button"
        onClick={onRemove}
        tabIndex={x < 0 ? 0 : -1}
        className="absolute inset-y-0 right-0 rounded-[24px] bg-[#c9302c] text-[15px] font-medium text-white hover:bg-[#b52a26] motion-reduce:!transition-none"
        // Hidden only once the card has slid back over it, so it never peeks round the corners at rest.
        style={{ width: TILE, visibility: x < 0 ? "visible" : "hidden", transition: dragging || x < 0 ? "none" : "visibility 0s linear 260ms" }}
      >
        Remove
      </button>
      <div
        className="relative flex min-h-[76px] items-center gap-3 rounded-[24px] py-3 pr-5 pl-4 motion-reduce:!transition-none"
        style={{ backgroundColor: color, transform: `translate3d(${x}px,0,0)`, transition: dragging ? "none" : "transform 260ms cubic-bezier(0.23,1,0.32,1)" }}
      >
        <MealBody meal={meal} facts={[PERIOD_LABEL[meal.period], meal.minutes ? `${meal.minutes} min` : null]} />
        <button
          type="button"
          aria-label={`Edit ${meal.title}`}
          onClick={() => {
            if (swiped.current) return;
            if (open) setX(0);
            else onOpen();
          }}
          className="absolute inset-0 rounded-[24px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        />
      </div>
    </article>
  );
}
