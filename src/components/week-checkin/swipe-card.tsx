"use client";

import { useRef, useState, type ReactNode } from "react";
import { clsx } from "clsx";

const TILE = 88; // px: the tile that waits at an edge
const REVEAL = TILE + 8; // px the card slides: the tile and an 8px gap
const START = 10; // px of clear sideways travel before a swipe takes over

export type SwipeAction = { label: string; danger?: boolean; onPress(): void };

/**
 * A coloured card that slides like an iOS list row. Swiped left it uncovers `end` at its right edge, swiped right `start`
 * at its left. From the keyboard the arrows do the same, and Delete goes to the red one. Tapping the card is `onOpen`.
 */
export function SwipeCard({ label, openLabel, color, start, end, clip, className, onOpen, children }: {
  label: string;
  openLabel: string;
  color: string;
  start?: SwipeAction;
  end?: SwipeAction;
  /** Cuts the sliding card off at its own edges, for a card inside a box. */
  clip?: boolean;
  /** The corners and padding. */
  className: string;
  onOpen(): void;
  children: ReactNode;
}) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const g = useRef<{ id: number; sx: number; sy: number; base: number; on: boolean } | null>(null);
  const swiped = useRef(false); // the click that ends a swipe is not a tap
  const min = end ? -REVEAL : 0;
  const max = start ? REVEAL : 0;
  const clamp = (v: number) => Math.max(min * 1.25, Math.min(max * 1.25, v));
  const rest = (v: number) => (v <= -REVEAL / 2 ? min : v >= REVEAL / 2 ? max : 0);
  const round = clip ? "rounded-[20px]" : "rounded-[24px]";

  const tile = (action: SwipeAction, side: "left" | "right") => {
    const shown = side === "left" ? x > 0 : x < 0;
    return (
      <button
        type="button"
        onClick={() => {
          setX(0);
          action.onPress();
        }}
        tabIndex={shown ? 0 : -1}
        className={clsx(
          "absolute inset-y-0 px-3 text-[15px] leading-5 font-medium text-white motion-reduce:!transition-none",
          round,
          side === "left" ? "left-0" : "right-0",
          action.danger ? "bg-[#c9302c] hover:bg-[#b52a26]" : "bg-fig hover:opacity-90",
          clip && "focus-visible:-outline-offset-4 focus-visible:outline-white",
        )}
        // Hidden only once the card has slid back over it, so it never peeks round the corners at rest.
        style={{ width: TILE, visibility: shown ? "visible" : "hidden", transition: dragging || shown ? "none" : "visibility 0s linear 260ms" }}
      >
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
        setX(rest(clamp(s.base + e.clientX - s.sx)));
      }}
      onPointerCancel={() => {
        g.current = null;
        setDragging(false);
        setX(rest(x));
      }}
      className={clsx("relative text-ink select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", round, clip && "overflow-hidden")}
      // At rest the whole card is its colour; slid, the ground is clear so the gap beside the tile shows the page (it returns once the glide home ends).
      style={{ touchAction: "pan-y", backgroundColor: x !== 0 ? "transparent" : color, transition: x !== 0 ? "none" : "background-color 0s linear 260ms" }}
    >
      {start && tile(start, "left")}
      {end && tile(end, "right")}
      <div
        data-card
        className={clsx("relative flex min-h-[76px] items-center gap-3 motion-reduce:!transition-none", round, className)}
        // The click that ends a swipe, and a tap on a card that's slid open, reach none of the card's buttons.
        onClickCapture={(e) => {
          if (!swiped.current && x === 0) return;
          e.stopPropagation();
          if (!swiped.current) setX(0);
        }}
        style={{ backgroundColor: color, transform: `translate3d(${x}px,0,0)`, transition: dragging ? "none" : "transform 260ms cubic-bezier(0.23,1,0.32,1)" }}
      >
        {children}
        <button
          type="button"
          aria-label={openLabel}
          onClick={onOpen}
          className={clsx("absolute inset-0 focus-visible:outline-2 focus-visible:outline-ink", round, clip ? "focus-visible:-outline-offset-2" : "focus-visible:outline-offset-2")}
        />
      </div>
    </Card>
  );
}
