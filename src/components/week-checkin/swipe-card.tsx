"use client";

import { useRef, useState, type ReactNode } from "react";
import { clsx } from "clsx";

const TILE = 88; // px: the tile that waits at an edge
const SMALL = 64; // px: one of several
const GAP = 8; // px between tiles, and beside the card
const PULL = 48; // px past which letting go opens or closes it
/** How far the card slides: its tiles and the gap after each. */
const reveal = (n: number) => (n > 1 ? SMALL + GAP : TILE + GAP) * n;
const START = 10; // px of clear sideways travel before a swipe takes over

export type SwipeAction = { label: string; danger?: boolean; /** Over the label. */ icon?: ReactNode; /** Its colours, if not the usual ones. */ cls?: string; onPress(): void };

/**
 * A coloured card that slides like an iOS list row. Swiped left it uncovers `end` at its right edge, swiped right `start`
 * at its left, one tile or several. From the keyboard the arrows do the same, and Delete goes to the red one. Tapping the card is `onOpen`.
 */
export function SwipeCard({ label, openLabel, color, start, end, clip, className, foot, missed, onOpen, children }: {
  label: string;
  openLabel: string;
  color: string;
  start?: SwipeAction;
  end?: SwipeAction | SwipeAction[];
  /** Cuts the sliding card off at its own edges, for a card inside a box. */
  clip?: boolean;
  /** The corners and padding. */
  className: string;
  /** Controls of its own along the bottom, over the part that opens it. */
  foot?: ReactNode;
  /** A meal that wasn't made. */
  missed?: boolean;
  /** Without it, a tap does nothing. */
  onOpen?(): void;
  children: ReactNode;
}) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const g = useRef<{ id: number; sx: number; sy: number; base: number; on: boolean } | null>(null);
  const swiped = useRef(false); // the click that ends a swipe is not a tap
  const ends = end ? [end].flat() : [];
  const min = -reveal(ends.length);
  const max = start ? reveal(1) : 0;
  const clamp = (v: number) => Math.max(min - 24, Math.min(max + 24, v));
  /** Where it settles: a short pull from rest opens it, and the same pull back closes it, however far it slides. */
  const rest = (v: number, from: number) => {
    if (from < 0 && v < 0) return v >= from + PULL ? 0 : min;
    if (from > 0 && v > 0) return v <= from - PULL ? 0 : max;
    return v <= -PULL ? min : v >= PULL ? max : 0;
  };
  const round = "rounded-xl"; // inside a 16px box

  const tile = (action: SwipeAction, side: "left" | "right", n = 0, of = 1) => {
    const shown = side === "left" ? x > 0 : x < 0;
    return (
      <button
        key={action.label}
        type="button"
        onClick={() => {
          setX(0);
          action.onPress();
        }}
        tabIndex={shown ? 0 : -1}
        className={clsx(
          "absolute inset-y-0 font-medium motion-reduce:!transition-none",
          of > 1 ? "px-1 text-[13px] leading-5" : "px-3 text-[15px] leading-5",
          round,
          action.cls ?? (action.danger ? "bg-[#c9302c] text-white hover:bg-[#b52a26]" : "bg-fig text-white hover:opacity-90"),
          clip && "focus-visible:-outline-offset-4 focus-visible:outline-white",
        )}
        // Hidden only once the card has slid back over it, so it never peeks round the corners at rest.
        style={{ width: of > 1 ? SMALL : TILE, [side]: (of - 1 - n) * (SMALL + GAP), visibility: shown ? "visible" : "hidden", transition: dragging || shown ? "none" : "visibility 0s linear 260ms" }}
      >
        {action.icon && <span className="mb-1 flex justify-center">{action.icon}</span>}
        {action.label}
      </button>
    );
  };

  // In a list the row is already an item, so only a card on its own is an article.
  const Card = clip ? "div" : "article";
  return (
    <Card
      role={clip ? "group" : undefined}
      aria-label={label}
      data-missed={missed || undefined}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          setX(start?.danger ? max : min);
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setX(x > 0 ? 0 : min);
        }
        if (e.key === "ArrowRight") setX(x < 0 ? 0 : max);
        if (e.key === "Escape") setX(0);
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
        setX(rest(clamp(s.base + e.clientX - s.sx), s.base));
      }}
      onPointerCancel={() => {
        const from = g.current?.base ?? 0;
        g.current = null;
        setDragging(false);
        setX(rest(x, from));
      }}
      className={clsx("relative text-ink select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", round, clip && "overflow-hidden")}
      // At rest the whole card is its colour; slid, the ground is clear so the gap beside the tile shows the page (it returns once the glide home ends).
      style={{ touchAction: "pan-y", backgroundColor: x !== 0 ? "transparent" : color, transition: x !== 0 ? "none" : "background-color 0s linear 260ms" }}
    >
      {start && tile(start, "left")}
      {ends.map((a, n) => tile(a, "right", n, ends.length))}
      <div
        data-card
        className={clsx("relative flex min-h-[76px] items-center gap-3 motion-reduce:!transition-none", foot && "flex-wrap", round, className)}
        style={{ backgroundColor: color, transform: `translate3d(${x}px,0,0)`, transition: dragging ? "none" : "transform 260ms cubic-bezier(0.23,1,0.32,1)" }}
      >
        {children}
        {(onOpen || x !== 0) && <button
          type="button"
          aria-label={onOpen ? openLabel : "Close"}
          onClick={() => {
            if (swiped.current) return;
            if (x !== 0) setX(0);
            else onOpen?.();
          }}
          // Slid, a tap anywhere on the card only closes it, even over the controls in `foot`.
          className={clsx("absolute inset-0 focus-visible:outline-2 focus-visible:outline-ink", x !== 0 && "z-20", round, clip ? "focus-visible:-outline-offset-2" : "focus-visible:outline-offset-2")}
        />}
        {foot}
      </div>
    </Card>
  );
}
