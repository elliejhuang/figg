import { clsx } from "clsx";

const SIZES = [
  { size: 0.5, shown: "½×", said: "Half the recipe" },
  { size: 1, shown: "1×", said: "The recipe as written" },
  { size: 2, shown: "2×", said: "Double the recipe" },
  { size: 4, shown: "4×", said: "Four times the recipe" },
] as const;

/**
 * How much of the recipe she's making right now. Ellie, Dec 26: "you can double it when you're actually cooking", and
 * "just ... for the time I'm making it", so it lives only here and never touches the saved recipe. A size asked for by
 * voice that isn't one of these ("make it three servings") leaves them all unpicked.
 */
export function ScaleButtons({ value, onPick }: { value: number; onPick(size: number): void }) {
  return (
    <div role="group" aria-label="Change all amounts" className="flex shrink-0 items-center justify-between gap-2 px-6 pt-2">
      <span aria-hidden className="text-[13px] leading-5 text-fig">Change all amounts</span>
      <span className="flex gap-1.5">
        {SIZES.map(({ size, shown, said }) => {
          const on = Math.abs(value / size - 1) < 0.01;
          return (
            <button
              key={size}
              type="button"
              aria-label={said}
              aria-pressed={on}
              onClick={() => !on && onPick(size)}
              className={clsx("h-11 min-w-11 rounded-btn px-2 text-[15px] leading-5 font-medium tabular-nums focus-visible:outline-ink", on ? "bg-fig text-white" : "bg-white/60 text-ink hover:bg-white")}
            >
              {shown}
            </button>
          );
        })}
      </span>
    </div>
  );
}
