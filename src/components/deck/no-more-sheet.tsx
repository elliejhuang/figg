"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { NO_REASONS } from "@/lib/plan/types";
import { BottomSheet, useCloseSheet } from "../bottom-sheet";

type Answer = (reasons: string[], note: string) => void;

/**
 * Why a dish shouldn't be planned again (Ellie, Dec 31: "it should just ask why with the title and stuff no need to swap it out").
 * Nothing is saved until Done, so Back is the way out of a tap that was a mistake.
 */
export function NoMoreSheet({ title, onDone, onClose }: { title: string; onDone: Answer; onClose(): void }) {
  return (
    <BottomSheet back label="Don’t give me this again" title={<span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span>} onClose={onClose}>
      <Why onDone={onDone} />
    </BottomSheet>
  );
}

function Why({ onDone }: { onDone: Answer }) {
  const close = useCloseSheet();
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState("");
  return (
    <div className="overflow-y-auto overscroll-contain px-5 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      <div role="group" aria-labelledby="no-more-why">
        <p id="no-more-why" className="text-[15px] leading-5 font-medium text-ink">Why?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {NO_REASONS.map((r) => {
            const on = reasons.includes(r);
            return (
              <button
                key={r}
                type="button"
                aria-pressed={on}
                onClick={() => setReasons((all) => (on ? all.filter((x) => x !== r) : [...all, r]))}
                className={clsx("min-h-11 rounded-btn px-4 text-[15px] leading-5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ink", on ? "bg-fig font-medium text-white" : "bg-card text-ink")}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>
      <textarea
        aria-label="Add a note for Claude"
        placeholder="Add a note for Claude"
        value={note}
        maxLength={500}
        rows={2}
        onChange={(e) => setNote(e.target.value)}
        className="mt-3 block min-h-[72px] w-full resize-none rounded-btn bg-card px-4 py-3 text-[16px] leading-6 text-ink [field-sizing:content] placeholder:text-secondary focus:outline-2 focus:outline-ink"
      />
      <button type="button" onClick={() => close(() => onDone(reasons, note.trim()))} className="btn btn-primary mt-4 h-[52px] w-full">
        Done
      </button>
    </div>
  );
}
