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
 *
 * Ellie, Dec 30: "change amts should go somewhere more intuitive". It sits over the amounts it changes, built like the
 * Ingredients and Steps switch, and says how much that makes.
 */
export function ScaleButtons({ value, servings, onPick }: { value: number; servings: number; onPick(size: number): void }) {
  const makes = Math.round(servings * 10) / 10;
  return (
    <div role="group" aria-label="Change all amounts" className="shrink-0 px-6 pt-4">
      <div className="flex rounded-btn bg-fig/[0.14] px-[3px]">
        {SIZES.map(({ size, shown, said }) => {
          const on = Math.abs(value / size - 1) < 0.01;
          return (
            <button
              key={size}
              type="button"
              aria-label={said}
              aria-pressed={on}
              onClick={() => !on && onPick(size)}
              // The whole 44px takes the tap; the white part sits 3px inside it.
              className="flex h-11 min-w-0 flex-1 items-center rounded-btn text-[15px] leading-5 font-medium tabular-nums focus-visible:outline-ink"
            >
              <span className={clsx("flex h-[38px] w-full items-center justify-center rounded-[11px] transition-colors duration-150", on ? "bg-white text-ink" : "text-fig")}>{shown}</span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-2 text-center text-[13px] leading-5 text-fig tabular-nums">
        Makes {makes} serving{makes === 1 ? "" : "s"}
      </p>
    </div>
  );
}
