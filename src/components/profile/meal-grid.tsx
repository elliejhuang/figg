"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { clsx } from "clsx";
import { CookedSheet, uploadToRecipe, type CookedActions } from "@/components/deck/cooked-sheet";
import { FigPhoto } from "@/components/fig";
import { Plate } from "@/components/plate";
import { ProfileTop, nameText, onColor, onWhite } from "@/components/profile-picture";
import { RecipeImage } from "@/components/recipe-image";
import { RecipeSheet } from "@/components/recipe-sheet";
import { Stars } from "@/components/week-checkin/made-card";
import { plateFor } from "@/lib/plates";
import { PERIOD_COLOR, type MadeTime } from "@/lib/plan/types";

const PAGE = 60; // plates drawn at a time: each is a detailed drawing, and a year of meals is a lot of them

const words = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", o);
const month = (iso: string) => words(iso, { month: "long", year: "numeric" });
const day = (iso: string) => words(iso, { month: "short", day: "numeric" });

/** What a plate in the grid needs, whether it's hers or a friend's. */
type Made = Pick<MadeTime, "mealId" | "recipeId" | "title" | "date" | "rating" | "plate" | "crop"> & Partial<Pick<MadeTime, "imageUrl" | "photoUrl">>;

/** One time something was made: its plate, its name and the day. Tap it for the recipe. */
function Tile({ meal, onOpen }: { meal: Made; onOpen(): void }) {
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

/** Meals made, newest first, month by month. */
export function MadeGrid<M extends Made>({ meals, onOpen, empty }: { meals: M[]; onOpen(meal: M): void; empty: string }) {
  const [count, setCount] = useState(PAGE);
  const months: { name: string; meals: M[] }[] = [];
  for (const m of meals.slice(0, count)) {
    const of = month(m.date);
    if (months.at(-1)?.name === of) months.at(-1)!.meals.push(m);
    else months.push({ name: of, meals: [m] });
  }
  return (
    <>
      {!meals.length && <p className="px-6 py-12 text-center text-[15px] leading-6 text-secondary [overflow-wrap:anywhere]">{empty}</p>}
      {months.map(({ name: of, meals: made }) => (
        <section key={of} aria-label={of} className="mt-6 first-of-type:mt-2.5">
          <h2 className="mb-2 text-[13px] leading-5 font-medium text-secondary">{of}</h2>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5">
            {made.map((m) => (
              <Tile key={m.mealId} meal={m} onOpen={() => onOpen(m)} />
            ))}
          </ul>
        </section>
      ))}
      {meals.length > count && (
        <button type="button" onClick={() => setCount((c) => c + PAGE)} className="mt-6 h-11 w-full rounded-btn bg-card px-4 text-[15px] leading-5 font-medium text-ink hover:bg-pill focus-visible:outline-ink">
          Show more
        </button>
      )}
    </>
  );
}

export const mealCount = (n: number) => `${n} ${n === 1 ? "meal" : "meals"}`;

/**
 * Ellie, Dec 27: "a history of all the meals you've made. Like even if you've like remade a meal, like showing that again
 * and then just showing that in like a grid on your profile".
 */
export function MealGrid({ meals, name, actions }: { meals: MadeTime[]; name: string; actions: CookedActions }) {
  const router = useRouter();
  const [open, setOpen] = useState<MadeTime | null>(null);
  const [rating, setRating] = useState<MadeTime | null>(null);
  const [start, setStart] = useState<"rate" | "wheel">("rate");
  const cook = (m: MadeTime, from: "rate" | "wheel") => {
    setStart(from);
    setRating(m);
  };

  return (
    <div className="mx-auto max-w-md">
      <ProfileTop
        back={
          <Link href="/" aria-label="Back to meal plan" className={clsx("icon-btn", onColor)}>
            <ChevronLeft size={20} strokeWidth={1.75} />
          </Link>
        }
        action={<Link href="/account" className={clsx("flex", onWhite)}>Edit profile</Link>}
      >
        <h1 className={clsx(nameText, "[overflow-wrap:anywhere]")}>{name || "Your profile"}</h1>
        {meals.length > 0 && <p className="mt-0.5 text-[15px] leading-5 text-fig tabular-nums">{mealCount(meals.length)}</p>}
      </ProfileTop>

      <MadeGrid meals={meals} onOpen={(m) => setOpen(m)} empty="Nothing here yet. Meals you make show up here." />

      {open && (
        <RecipeSheet
          key={open.mealId}
          recipe={{ id: open.recipeId, title: open.title, imageUrl: open.imageUrl ?? null, plate: open.plate }}
          color={open.period ? PERIOD_COLOR[open.period] : "var(--color-card)"}
          made={{ date: open.date, rating: open.rating, onRate: () => cook(open, "rate"), onWheel: open.inRotation ? undefined : () => cook(open, "wheel") }}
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
          start={start}
          actions={{
            ...actions,
            async uploadPhoto(...upload) {
              const url = await uploadToRecipe(...upload);
              // An upload isn't a server action, so the page has to be told.
              router.refresh();
              return url;
            },
          }}
          onClose={() => {
            setRating(null);
            // Its plate, photo or place on the wheel may have changed.
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
