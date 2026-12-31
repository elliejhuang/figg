import type { CSSProperties } from "react";
import { FIG_COLOR } from "@/lib/app-icon";
import { FigBody } from "./fig";

/**
 * The app icon's fig, leaning in from the right and looking at what's beside it. It fills the bottom right corner of a box
 * that hides what sticks out, so neither its foot nor any ground shows there. `size` is any CSS length.
 */
export function PeekingFig({ size }: { size: string }) {
  return (
    <svg
      aria-hidden
      data-peeking-fig
      viewBox="0 0 100 100"
      className="pointer-events-none absolute right-[calc(var(--fig)*-0.35)] bottom-[calc(var(--fig)*-0.26)] size-(--fig) origin-[50%_66%] -rotate-[28deg]"
      style={{ "--fig": size } as CSSProperties}
    >
      <FigBody />
      {[39, 61].map((x) => (
        <g key={x}>
          <circle cx={x} cy="64" r="9" fill="#fff" />
          <circle cx={x - 0.6} cy="60.2" r="5" fill={FIG_COLOR.pupil} />
        </g>
      ))}
    </svg>
  );
}
