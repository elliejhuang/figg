"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { FigBody } from "@/components/fig";
import { Rim } from "@/components/plate";
import { useReducedMotion } from "@/components/deck/use-reduced-motion";
import { FIG_COLOR } from "@/lib/app-icon";
import { NEW_STEP, newLabel, snapNew } from "@/lib/plan/new-share";
import type { PlateName } from "@/lib/plates";
import css from "./new-share.module.css";

/** One plate for every ten percent. Neighbours differ in colour, so each turn shows. */
const ROW: PlateName[] = ["scallops", "vine", "seeds", "checks", "daisies", "waves", "cherries", "slices", "scallops", "seeds"];
/** How far a finger moves sideways before it's a drag, so scrolling the page past Figg never moves it. */
const SLOP = 5;

type Drag = { id: number; startX: number; /** From the finger to Figg's middle, so it doesn't jump when picked up. */ hold: number; moving: boolean; lastX: number };

/**
 * How much of next week is new recipes. Figg walks along ten plain plates, and each one it passes turns over to a painted
 * one (Ellie, Dec 29: "make it like a fun interaction so it's not just like a boring slider"). Sleepy among the old
 * favorites, wide-eyed when it's all new. Underneath is an ordinary range input, for keyboards and VoiceOver.
 */
export function NewShare({ value, onChange }: { value: number; onChange(percent: number): void }) {
  const track = useRef<HTMLDivElement>(null);
  const hopper = useRef<HTMLSpanElement>(null);
  const drag = useRef<Drag | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Where Figg is while it's held, 0 to 100. Null once it's let go: then it stands at the value. */
  const [held, setHeld] = useState<number | null>(null);
  const [lean, setLean] = useState(0);
  const calm = useReducedMotion();
  useEffect(() => () => clearTimeout(settle.current), []);

  const at = held ?? value;
  const percentAt = (x: number) => {
    const box = track.current!.getBoundingClientRect();
    return Math.min(100, Math.max(0, ((x - box.left) / box.width) * 100));
  };

  function set(percent: number) {
    const next = snapNew(percent);
    if (next === value) return;
    onChange(next);
    if (!calm) hopper.current?.animate({ transform: ["none", "translateY(-5px)", "none"] }, { duration: 200, easing: "ease-out" });
  }

  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (drag.current || e.button !== 0) return;
    const box = track.current!.getBoundingClientRect();
    const off = box.left + (value / 100) * box.width - e.clientX;
    drag.current = { id: e.pointerId, startX: e.clientX, hold: Math.abs(off) <= 32 ? off : 0, moving: false, lastX: e.clientX };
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
    // Leans back from where it's going, and rights itself when the finger rests.
    setLean(Math.max(-16, Math.min(16, (d.lastX - e.clientX) * 2.5)));
    d.lastX = e.clientX;
    clearTimeout(settle.current);
    settle.current = setTimeout(() => setLean(0), 80);
  }
  function end(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    // A tap sends Figg there. A cancelled one was the page scrolling.
    if (!d.moving && e.type === "pointerup") set(percentAt(e.clientX + d.hold));
    setHeld(null);
    setLean(0);
  }

  return (
    <div className="rounded-[24px] bg-white px-5 pt-5 pb-4">
      <p aria-hidden className="text-center text-[17px] leading-6 font-medium tabular-nums">{newLabel(value)}</p>
      <div
        data-new-share={value}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className="relative mt-1 cursor-grab touch-pan-y rounded-btn pt-[60px] pb-3 select-none active:cursor-grabbing has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink"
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
        <div ref={track} aria-hidden className="relative mx-5 grid grid-cols-10">
          {ROW.map((name, i) => (
            <span key={i} data-new={value > i * NEW_STEP} className={clsx(css.plate, value > i * NEW_STEP && css.turned)}>
              <span className={css.plain} />
              <span className={css.painted}><Rim name={name} /></span>
            </span>
          ))}
          <span className={clsx(css.seat, held !== null && css.held)} style={{ transform: `translateX(${at}%)` }}>
            <span ref={hopper} className={css.hopper}>
              <span className={css.fig} style={{ transform: `rotate(${lean}deg)` }}>
                <Figg percent={at} />
              </span>
            </span>
          </span>
        </div>
      </div>
      <div aria-hidden className="flex justify-between text-[13px] leading-5 text-secondary">
        <span>Old favorites</span>
        <span>All new</span>
      </div>
    </div>
  );
}

/** Its eyes open as the week gets newer, and look at what's coming. */
function Figg({ percent }: { percent: number }) {
  const awake = percent / 100;
  const r = 8.4 + awake * 3;
  return (
    <svg viewBox="0 0 100 100" className="size-full overflow-visible">
      <FigBody />
      {[39, 61].map((x) => (
        <g key={x} className={css.eye} style={{ transform: `scale(${r / 9})`, transformOrigin: `${x}px 64px` }}>
          <circle cx={x} cy="64" r="9" fill="#fff" />
          <circle cx={x + 3} cy="64" r={5} fill={FIG_COLOR.pupil} />
          {/* The lid: half shut at none, gone by a third. */}
          <path d={`M${x - 9.6} 64A9.6 9.6 0 0 1 ${x + 9.6} 64Z`} fill={FIG_COLOR.skin} className={css.lid} style={{ transform: `scaleY(${Math.max(0, 1 - percent / 30)})`, transformOrigin: `${x}px 54.4px` }} />
        </g>
      ))}
    </svg>
  );
}
