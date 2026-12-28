"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Settings2 } from "lucide-react";
import { CookedSheet, uploadToRecipe, type CookedActions } from "@/components/deck/cooked-sheet";
import { FigPhoto } from "@/components/fig";
import { Plate } from "@/components/plate";
import { ProfilePhoto } from "@/components/profile-photo";
import { RecipeImage } from "@/components/recipe-image";
import { RecipeSheet } from "@/components/recipe-sheet";
import { Stars } from "@/components/week-checkin/made-card";
import { plateFor } from "@/lib/plates";
import { PERIOD_COLOR, type MadeTime } from "@/lib/plan/types";

const PAGE = 60; // plates drawn at a time: each is a detailed drawing, and a year of meals is a lot of them

const words = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", o);
const month = (iso: string) => words(iso, { month: "long", year: "numeric" });
const day = (iso: string) => words(iso, { month: "short", day: "numeric" });

/** One time she made something: its plate, its name and the day. Tap it for the recipe, which has the rating in it. */
function Tile({ meal, onOpen }: { meal: MadeTime; onOpen(): void }) {
  const src = meal.photoUrl ?? meal.imageUrl;
  return (
    <li className="min-w-0">
      <button type="button" data-made={meal.mealId} onClick={onOpen} className="block w-full rounded-2xl text-center focus-visible:outline-offset-4 focus-visible:outline-ink">
        <span className="relative isolate block aspect-square w-full overflow-hidden rounded-full">
          <Plate name={plateFor({ id: meal.recipeId, plate: meal.plate })}>
            {src ? <RecipeImage src={src} sizes="120px" draggable={false} crop={meal.crop ?? undefined} /> : <FigPhoto />}
          </Plate>
        </span>
        <span className="mt-2 line-clamp-2 text-[13px] leading-[18px] font-medium text-ink [overflow-wrap:anywhere]">{meal.title}</span>
        <span className="mt-0.5 block text-[13px] leading-[18px] text-secondary tabular-nums">{day(meal.date)}</span>
        {/* Ellie, Dec 26: "instead of like the number and then the star, let's show the actual stars". */}
        {meal.rating && <span className="mt-1 flex justify-center"><Stars rating={meal.rating} small /></span>}
      </button>
    </li>
  );
}

/**
 * Ellie, Dec 27: "a history of all the meals you've made. Like even if you've like remade a meal, like showing that again
 * and then just showing that in like a grid on your profile".
 */
export function MealGrid({ meals, account = false, actions }: { meals: MadeTime[]; account?: boolean; actions: CookedActions }) {
  const router = useRouter();
  const [open, setOpen] = useState<MadeTime | null>(null);
  const [rating, setRating] = useState<MadeTime | null>(null);
  const [count, setCount] = useState(PAGE);
  const [error, setError] = useState("");

  const months: { name: string; meals: MadeTime[] }[] = [];
  for (const m of meals.slice(0, count)) {
    const name = month(m.date);
    if (months.at(-1)?.name === name) months.at(-1)!.meals.push(m);
    else months.push({ name, meals: [m] });
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="flex justify-between">
        <Link href="/" aria-label="Back to meal plan" className="icon-btn">
          <ChevronLeft size={20} strokeWidth={1.75} />
        </Link>
        {account && (
          <Link href="/account" aria-label="Account" className="icon-btn">
            <Settings2 size={20} strokeWidth={1.75} />
          </Link>
        )}
      </div>
      <header className="mt-4 flex items-center gap-4">
        <ProfilePhoto className="size-[72px] rounded-full border border-fig/25" hint onError={setError} />
        <div className="min-w-0">
          <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em]">Your meals</h1>
          {meals.length > 0 && <p className="text-[15px] leading-5 text-secondary">{meals.length} made</p>}
        </div>
      </header>
      {error && <p role="alert" className="mt-3 text-[13px] leading-5 text-warn">{error}</p>}

      {!meals.length && <p className="px-6 py-12 text-center text-[15px] leading-6 text-secondary">Nothing here yet. Meals you make show up here.</p>}
      {months.map(({ name, meals: made }) => (
        <section key={name} aria-label={name} className="mt-6">
          <h2 className="mb-2 text-[13px] leading-5 font-medium text-secondary">{name}</h2>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5">
            {made.map((m) => (
              <Tile key={m.mealId} meal={m} onOpen={() => setOpen(m)} />
            ))}
          </ul>
        </section>
      ))}
      {meals.length > count && (
        <button type="button" onClick={() => setCount((c) => c + PAGE)} className="mt-6 h-11 w-full rounded-btn bg-card px-4 text-[15px] leading-5 font-medium text-ink hover:bg-pill focus-visible:outline-ink">
          Show more
        </button>
      )}

      {open && (
        <RecipeSheet
          key={open.mealId}
          recipe={{ id: open.recipeId, title: open.title, imageUrl: open.imageUrl ?? null, plate: open.plate }}
          color={open.period ? PERIOD_COLOR[open.period] : "var(--color-card)"}
          made={{ date: open.date, rating: open.rating, onRate: () => setRating(open) }}
          onClose={() => {
            setOpen(null);
            // Its photo or plate may have changed in there.
            router.refresh();
          }}
        />
      )}
      {rating && (
        <CookedSheet
          key={rating.mealId}
          meal={rating}
          actions={{
            ...actions,
            async uploadPhoto(...upload) {
              const url = await uploadToRecipe(...upload);
              // An upload isn't a server action, so the page has to be told.
              router.refresh();
              return url;
            },
          }}
          onClose={() => setRating(null)}
        />
      )}
    </div>
  );
}
