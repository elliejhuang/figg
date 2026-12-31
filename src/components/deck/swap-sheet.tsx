"use client";

import { clsx } from "clsx";
import { BottomSheet, useCloseSheet } from "../bottom-sheet";
import { FoodIcon } from "../food-icons";
import { PERIOD_COLOR, PERIOD_LABEL, type DeckMeal, type SwapOption } from "@/lib/plan/types";
import { Chevron } from "./icons";
import { dedupeSwaps, grams, num } from "./format";

/** A bottom sheet of replacements for one card. Feedback r7: one plain list, whatever each one comes from. */
export function SwapSheet({ meal, onPick, onClose }: { meal: DeckMeal; onPick(option: SwapOption): void; onClose(): void }) {
  const label = `Swap ${PERIOD_LABEL[meal.period].toLowerCase()}`;
  return (
    <BottomSheet label={label} title={<><FoodIcon name={meal.period} size={26} className="shrink-0" />{label}</>} onClose={onClose}>
      <Options meal={meal} onPick={onPick} />
    </BottomSheet>
  );
}

function Options({ meal, onPick }: { meal: DeckMeal; onPick(option: SwapOption): void }) {
  const close = useCloseSheet();
  // Feedback r6: "you shouldn't repeat": each dish once, whatever days it's on. The deck lists the soonest day first,
  // and has already left out days that can't be traded.
  const offered = dedupeSwaps(meal.swapOptions, meal);
  return (
    <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      {offered.length === 0 ? (
        <div className="rounded-[20px] bg-card px-5 py-8 text-center">
          <p className="text-[15px] font-medium text-ink">No swaps for this one</p>
          <p className="mt-1 text-[13px] leading-5 text-secondary">Nothing else fits this slot yet.</p>
          <button type="button" onClick={() => close()} className="btn btn-primary mt-4 px-6">
            Keep it
          </button>
        </div>
      ) : (
        // Ellie, Dec 26: each option is a card in the colour its meal has on Plan, with its photo when there is one.
        <ul className="flex flex-col gap-2">
          {offered.map((o) => (
            <li key={o.key} data-swap-option>
              <button
                type="button"
                onClick={() => close(() => onPick(o))}
                style={{ backgroundColor: PERIOD_COLOR[meal.period] }}
                className="flex min-h-20 w-full items-center gap-3 rounded-[20px] py-3 pr-4 pl-3 text-left hover:brightness-[0.97] focus-visible:outline-ink"
              >
                {o.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.imageUrl} alt="" className="meal-photo size-14 shrink-0" />
                )}
                <span className={clsx("min-w-0 flex-1", !o.imageUrl && "pl-2")}>
                  <span className="line-clamp-2 text-[15px] leading-5 font-medium text-ink [overflow-wrap:anywhere]">
                    {o.title}
                  </span>
                  {o.variant && <span className="line-clamp-2 text-[13px] leading-[18px] text-ink [overflow-wrap:anywhere]">{o.variant}</span>}
                  <span className="block truncate text-[13px] leading-[18px] text-fig">
                    {o.when ? `${o.when} · ` : ""}
                    {num(o.macros.calories)} kcal · {grams(o.macros.proteinG)} protein
                    {o.minutes ? ` · ${o.minutes} min` : ""}
                  </span>
                </span>
                <span className="text-fig">
                  <Chevron />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
