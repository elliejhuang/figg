import { clsx } from "clsx";
import { formatQuantity } from "@/lib/units";

/**
 * How many servings she's making right now. Ellie, Dec 26: "you can double it when you're actually cooking", and "just ...
 * for the time I'm making it", so it lives only here and never touches the saved recipe.
 *
 * Ellie, Dec 30: "change amts should go somewhere more intuitive", so it sits over the amounts it changes; then "make it more
 * clear when smthg is one vs 2 servings. Default should be 1?", so it counts servings, not times the recipe. The whole
 * recipe is always one of the choices. A number asked for by voice that isn't here leaves them all unpicked.
 */
export function ServingsButtons({ servings, makes, onPick }: { servings: number; makes: number; onPick(servings: number): void }) {
  const choices = [...new Set([0.5, 1, 2, 4, makes])].sort((a, b) => a - b);
  const say = (n: number) => `${formatQuantity(n)} serving${n <= 1 ? "" : "s"}`;
  return (
    <div role="group" aria-label="Servings to make" className="shrink-0 px-6 pt-4">
      <div className="flex rounded-btn bg-fig/[0.14] px-[3px]">
        {choices.map((n) => {
          const on = Math.abs(servings / n - 1) < 0.01;
          return (
            <button
              key={n}
              type="button"
              aria-label={n === 0.5 ? "Half a serving" : say(n)}
              aria-pressed={on}
              onClick={() => !on && onPick(n)}
              // The whole 44px takes the tap; the white part sits 3px inside it.
              className="flex h-11 min-w-0 flex-1 items-center rounded-btn text-[15px] leading-5 font-medium tabular-nums focus-visible:outline-ink"
            >
              <span className={clsx("flex h-[38px] w-full items-center justify-center rounded-[11px] transition-colors duration-150", on ? "bg-white text-ink" : "text-fig")}>{formatQuantity(n)}</span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-2 text-center text-[13px] leading-5 text-fig tabular-nums">
        For {say(servings)}
        {makes > 1 && Math.abs(servings / makes - 1) >= 0.01 && ` · recipe makes ${makes}`}
      </p>
    </div>
  );
}
