import { FIG_COLOR } from "@/lib/app-icon";
import { FigBody } from "./fig";

/** Behind the whole sign-in page: plain beige, and the app icon's fig looking up at the form from the foot of the screen. It shrinks on short phones so it stays clear of the words. */
export function PeekingFig() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-[#fbf5ea]">
      <svg viewBox="0 0 100 100" className="absolute -bottom-[calc(min(21rem,44svh)*0.2)] left-1/2 size-[min(21rem,44svh)] -translate-x-1/2">
        <FigBody />
        {[39, 61].map((x) => (
          <g key={x}>
            <circle cx={x} cy="64" r="9" fill="#fff" />
            <circle cx={x - 1.5} cy="60.5" r="5" fill={FIG_COLOR.pupil} />
          </g>
        ))}
      </svg>
    </div>
  );
}
