"use client";

import { useRef, useState } from "react";
import { clsx } from "clsx";
import { wantsLessMotion } from "@/lib/motion/curves";
import { PLATE_INSET } from "@/lib/motion/photo-flight";
import { GLAZE } from "./plate";
import { RecipeImage, type Crop } from "./recipe-image";

/** More than this don't fit under the plate as dots, so they're counted in words. */
const MOST_DOTS = 8;

/** Which photo is on the plate, and a way to turn to another. */
export function usePlatePhotos(count: number) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = (to: number) => track.current?.scrollTo({ left: to * track.current.clientWidth, behavior: wantsLessMotion() ? "instant" : "smooth" });
  // One fewer than before can leave it past the end.
  return { track, at: Math.min(at, Math.max(0, count - 1)), setAt, go };
}
type Turning = ReturnType<typeof usePlatePhotos>;

/**
 * Ellie, Jan 1, 2027: "maybe merged recipes can show like multiple photos", and picked swiping the plate. The rim stays and the food
 * slides. It lies over the plate's button, since a button can't be scrolled inside in every browser; the button is still there
 * for a keyboard.
 */
export function PlatePhotos({ photos, crop, turning: { track, setAt }, onTap }: { photos: string[]; /** Where the first one's circle sits. The others have none of their own. */ crop: Crop; turning: Turning; onTap?(): void }) {
  return (
    <div
      ref={track}
      data-plate-photos
      aria-hidden
      // A strip that scrolls can be tabbed to in Chrome. The button under it is the one for a keyboard.
      tabIndex={-1}
      onClick={onTap}
      onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      className={clsx("absolute isolate flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", onTap && "cursor-pointer")}
      // The plate's own middle, so the photo on the button under it never shows through: while the next one loads, or past the ends.
      style={{ inset: PLATE_INSET, background: GLAZE }}
    >
      {photos.map((src, i) => (
        <div key={src} className="relative size-full shrink-0 snap-start snap-always overflow-hidden">
          <RecipeImage src={src} sizes="120px" eager={i < 2} draggable={false} crop={i === 0 ? crop : undefined} />
        </div>
      ))}
    </div>
  );
}

/**
 * The dots, 10px under the plate. One button, as wide as the plate: each tap turns to the next photo, and after the last to the
 * first. It hangs from the plate, so a tall name beside it can't push the dots away; the header leaves `DOTS_ROOM` under it. It
 * starts on the plate's rim to be 44px tall.
 */
export function PlateDots({ count, turning: { at, go } }: { count: number; turning: Turning }) {
  return (
    <button
      type="button"
      aria-label={`Photo ${at + 1} of ${count}. Next`}
      onClick={() => go((at + 1) % count)}
      className="absolute inset-x-0 top-[calc(100%-12px)] flex h-11 items-start justify-center gap-1.5 rounded-lg pt-[22px] transition-opacity duration-200 ease-out focus-visible:outline-ink motion-reduce:transition-none starting:opacity-0"
    >
      {count > MOST_DOTS
        ? <span className="-mt-1 text-[13px] leading-4 text-fig tabular-nums">{at + 1} of {count}</span>
        : Array.from({ length: count }, (_, i) => <span key={i} data-dot={i === at ? "on" : ""} className={clsx("size-1.5 rounded-full bg-fig transition-opacity duration-200", i !== at && "opacity-30")} />)}
    </button>
  );
}
/** With the 16px already between the header and what follows: all of the dots' button that's under the plate. Padding, since margins would merge. */
export const DOTS_ROOM = "pb-4";
