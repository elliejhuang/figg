"use client";

import { useRef, useState } from "react";
import { clsx } from "clsx";
import { GLAZE } from "@/components/plate";
import { FIG_COLOR } from "@/lib/app-icon";
import { NEW_STEP, newLabel, snapNew } from "@/lib/plan/new-share";
import css from "./new-share.module.css";

/** How far a finger moves sideways before it's a drag, so scrolling the page past the handle never moves it. */
const SLOP = 5;
/** Half the handle. Its middle stops this far from either end of the line. */
const HALF = 22;

type Drag = { id: number; startX: number; /** From the finger to the handle's middle, so it doesn't jump when picked up. */ hold: number; moving: boolean };

/**
 * How much of next week is new recipes: a thick line with a small plate for a handle, which fills in a slice for every ten
 * percent (Ellie, Dec 30, picked it from pictures, with "labels right under it" and no words on the line). Underneath is an
 * ordinary range input, for keyboards and VoiceOver.
 */
export function NewShare({ value, onChange }: { value: number; onChange(percent: number): void }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  /** Where the handle is while it's held, 0 to 100. Null once it's let go: then it stands at the value. */
  const [held, setHeld] = useState<number | null>(null);
  const at = held ?? value;

  const percentAt = (x: number) => {
    const box = track.current!.getBoundingClientRect();
    return Math.min(100, Math.max(0, ((x - box.left) / box.width) * 100));
  };
  function set(percent: number) {
    const next = snapNew(percent);
    if (next !== value) onChange(next);
  }

  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (drag.current || e.button !== 0) return;
    const box = track.current!.getBoundingClientRect();
    const off = box.left + (value / 100) * box.width - e.clientX;
    drag.current = { id: e.pointerId, startX: e.clientX, hold: Math.abs(off) <= HALF + 6 ? off : 0, moving: false };
  }
  function move(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    if (!d.moving) {
      if (Math.abs(e.clientX - d.startX) < SLOP) return;
      d.moving = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const percent = percentAt(e.clientX + d.hold);
    setHeld(percent);
    set(percent);
  }
  function end(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    // A tap sends the handle there. A cancelled one was the page scrolling.
    if (!d.moving && e.type === "pointerup") set(percentAt(e.clientX + d.hold));
    setHeld(null);
  }

  return (
    <div
      data-new-share={value}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className={clsx(css.card, held !== null && css.held)}
    >
      <input
        type="range"
        aria-label="New recipes next week"
        aria-valuetext={newLabel(value)}
        min={0}
        max={100}
        step={NEW_STEP}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      />
      <div aria-hidden className="relative h-11">
        <div className={css.line}>
          <span className={css.fill} style={{ transform: `translateX(calc(${at}% + ${HALF - (at * HALF) / 50}px))` }} />
        </div>
        <div ref={track} data-track className="absolute inset-y-0" style={{ left: HALF, right: HALF }}>
          <span className={css.seat} style={{ transform: `translateX(${at}%)` }}>
            <span className={css.handle}><SlicedPlate slices={value / NEW_STEP} /></span>
          </span>
        </div>
      </div>
      {/* The percent keeps under the handle, and an end's words make way as it comes (Ellie, Dec 31: "i liked how it faded into
          the labels"). At the ends those words say it all. */}
      <div aria-hidden className={css.labels}>
        <span className={clsx(value === 0 && css.on, value > 0 && value <= 30 && css.away, value === 40 && css.awayIfNarrow)}>All favorites</span>
        <span className={clsx(value === 100 && css.on, value > 70 && value < 100 && css.away)}>All new</span>
        <div className="absolute inset-y-0" style={{ left: HALF, right: HALF }}>
          <span className={css.seat} style={{ transform: `translateX(${at}%)` }}>
            <span className={clsx(css.percent, (value === 0 || value === 100) && css.away)}>{value}% new</span>
          </span>
        </div>
      </div>
    </div>
  );
}

const turned = (i: number, r: number) => {
  const a = (i * 36 * Math.PI) / 180;
  // Rounded, because browsers and the server disagree on the last decimal.
  return `${(100 + r * Math.sin(a)).toFixed(2)} ${(100 - r * Math.cos(a)).toFixed(2)}`;
};

/** A small plate cut in ten, with this many slices on it. */
function SlicedPlate({ slices }: { slices: number }) {
  return (
    <svg viewBox="0 0 200 200" className="block size-full">
      <circle cx="100" cy="100" r="98" fill={GLAZE} stroke={FIG_COLOR.skin} strokeWidth="4" />
      <circle cx="100" cy="100" r="78" fill="#fff" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          data-slice={i < slices}
          d={`M100 100L${turned(i, 76)}A76 76 0 0 1 ${turned(i + 1, 76)}Z`}
          fill={FIG_COLOR.flesh}
          stroke="#fff"
          strokeWidth="5"
          className={clsx(css.slice, i < slices && css.served)}
        />
      ))}
    </svg>
  );
}
