"use client";

import { useRef } from "react";
import { clsx } from "clsx";
import { useSlidingPill } from "@/lib/motion/use-sliding-pill";

const SIDES = [
  { key: "again", label: "See again" },
  { key: "no", label: "No more" },
] as const;

/** Whether Claude should plan a dish again, on its card in Last week (Ellie, Dec 31: "it should be more clear which its going to tell claude u didnt like"). */
export function AgainSwitch({ title, no, onChange }: { title: string; no: boolean; onChange(no: boolean): void }) {
  const track = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLSpanElement>(null);
  const now = no ? "no" : "again";
  useSlidingPill(track, slider, now);
  return (
    <div
      ref={track}
      role="radiogroup"
      aria-label={`Plan ${title} again?`}
      // On a card that slides, a finger here is on the switch.
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        onChange(!no);
        track.current?.querySelector<HTMLElement>('[tabindex="-1"]')?.focus();
      }}
      className="relative isolate z-10 flex w-full rounded-btn bg-fig/[0.14] px-[3px]"
    >
      <span ref={slider} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />
      {SIDES.map((s) => (
        <button
          key={s.key}
          type="button"
          role="radio"
          aria-checked={s.key === now}
          tabIndex={s.key === now ? 0 : -1}
          onClick={() => s.key !== now && onChange(s.key === "no")}
          className="relative flex h-11 min-w-0 flex-1 items-center rounded-btn text-[15px] leading-5 font-medium focus-visible:outline-ink"
        >
          <span data-pill={s.key} className={clsx("flex h-[38px] w-full items-center justify-center rounded-[11px] px-2 transition-colors duration-150", s.key === now ? "bg-white text-ink" : "text-fig")}>{s.label}</span>
        </button>
      ))}
    </div>
  );
}
