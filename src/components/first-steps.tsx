"use client";

import Link from "next/link";
import { clsx } from "clsx";
import type { PlateName } from "@/lib/plates";
import { FigPhoto } from "./fig";
import { Plate } from "./plate";
import { ProfilePicture } from "./profile-picture";
import { RecipeImage } from "./recipe-image";

export type Steps = { /** She has picked a fig. */ fig: boolean; made: boolean };

const circle = "relative isolate flex size-[72px] items-center justify-center overflow-hidden rounded-full text-[20px] leading-7 font-medium tabular-nums";

/** Under the wheel until someone new has saved a recipe and made something: what's done is on a plate, what's next is a dashed one. */
export function FirstSteps({ steps, recipe, onAdd, onOpen }: {
  steps: Steps;
  /** The first one saved. */
  recipe?: { id: number; plate: PlateName; photo: string | null };
  onAdd(): void;
  onOpen(id: number): void;
}) {
  const plate = (name: PlateName, photo?: string | null) => <Plate name={name}>{photo ? <RecipeImage src={photo} sizes="72px" draggable={false} /> : <FigPhoto />}</Plate>;
  const all = [
    { label: "Your fig", done: steps.fig, picture: <ProfilePicture className="size-full" />, href: "/account" },
    { label: "First recipe", done: !!recipe, picture: recipe && plate(recipe.plate, recipe.photo), onPress: onAdd },
    { label: "First meal made", done: steps.made, picture: plate("checks"), onPress: recipe && (() => onOpen(recipe.id)) },
  ];
  const next = all.findIndex((s) => !s.done);
  return (
    <ol aria-label="First steps" className="mb-2 grid w-full grid-cols-3 rounded-[20px] bg-card px-2 py-4">
      {all.map((s, i) => {
        const inside = (
          <>
            <span className={clsx(circle, !s.done && ["border-2 border-dashed bg-white", i === next ? "border-fig text-fig" : "border-black/20 text-secondary"])}>{s.done ? s.picture : i + 1}</span>
            <span className={clsx("text-[13px] leading-[18px] font-medium", s.done ? "text-fig" : "text-ink")}>
              {s.label}
              {s.done && <span className="sr-only">, done</span>}
            </span>
          </>
        );
        const look = "flex w-full flex-col items-center gap-2 rounded-2xl px-1 text-center focus-visible:outline-2 focus-visible:outline-ink";
        return (
          <li key={s.label} aria-current={i === next ? "step" : undefined}>
            {s.done || (!s.href && !s.onPress) ? <span className={look}>{inside}</span> : s.href ? <Link href={s.href} className={look}>{inside}</Link> : <button type="button" onClick={s.onPress} className={look}>{inside}</button>}
          </li>
        );
      })}
    </ol>
  );
}
