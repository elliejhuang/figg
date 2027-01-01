"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EASE, wantsLessMotion } from "@/lib/motion/curves";
import { dishOf, type MadeMeal, type MissedMeal } from "@/lib/plan/checkin";
import type { Say } from "@/lib/plan/types";
import { MadeCard, MissedCard } from "./made-card";

type Item = { key: string; made?: MadeMeal; missed?: MissedMeal; often?: string; times: number };

/**
 * One card a dish, however often it came up: whether to plan it again is one question, and four cards asked it four times. It
 * shows the newest time it was rated, by the dish's own name instead of "Leftover ...". A dish that was made and
 * also skipped says both.
 */
function byDish(made: MadeMeal[], missed: MissedMeal[]): Item[] {
  const all = new Map<string, { made: MadeMeal[]; missed: MissedMeal[] }>();
  const of = (m: MadeMeal | MissedMeal) => all.get(dishOf(m)) ?? all.set(dishOf(m), { made: [], missed: [] }).get(dishOf(m))!;
  const newest = <T extends { date: string; id: number }>(l: T[]) => [...l].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  for (const m of made) of(m).made.push(m);
  for (const m of missed) of(m).missed.push(m);
  return [...all].map(([dish, times]) => {
    const [made, missed] = [newest(times.made), newest(times.missed)];
    // "Skipped 2×" counts only skips, and "Swapped 2×" only swaps.
    if (!made.length) return { key: `missed:${dish}`, missed: missed[0], times: missed.filter((m) => !m.swappedFor === !missed[0].swappedFor).length };
    const shown = made.find((m) => m.rating) ?? made[0];
    const skips = missed.filter((m) => !m.swappedFor);
    const skipped = skips.length;
    const often = [made.length > 1 && `Made ${made.length}×`, skipped > 0 && `${made.length > 1 ? "skipped" : "Skipped"} ${skipped > 1 ? `${skipped}×` : "once"}`].filter(Boolean).join(", ");
    return { key: `made:${dish}`, made: { ...shown, title: shown.dish ?? shown.title }, often: often || undefined, times: made.length };
  });
}
/** The best first, then what has no stars, then what wasn't made. */
const rank = (i: Item) => (i.made ? -(i.made.rating ?? 0) : 1);

/**
 * Last week's meals. Each has a heart, a mute and a delete, going by its stars until she says otherwise, and the deleted ones
 * sit together at the bottom (Ellie, Dec 31: "sort it with no more at the bottom"). A muted one stays in its place: it's coming back.
 */
export function LastMeals({ made, missed, says, onSay, onOpen }: {
  made: MadeMeal[];
  missed: MissedMeal[];
  /** What's said about a dish, by `dishOf`. */
  says(key: string): { say: Say | null; until?: string | null };
  onSay(meal: MadeMeal | MissedMeal, say: Say): void;
  onOpen(meal: MadeMeal | MissedMeal): void;
}) {
  const items = byDish(made, missed);
  const keyOf = (i: Item) => dishOf((i.made ?? i.missed)!);
  // A card shows what was tapped for a moment before it goes to its new place.
  const said = items.map(keyOf).filter((key) => says(key).say === "delete").sort().join("\n");
  const [placed, setPlaced] = useState(said);
  useEffect(() => {
    const t = setTimeout(() => setPlaced(said), 260);
    return () => clearTimeout(t);
  }, [said]);
  const down = new Set(placed.split("\n"));

  const isDown = (i: Item) => down.has(keyOf(i));
  const inOrder = items.sort((a, b) => Number(isDown(a)) - Number(isDown(b)) || rank(a) - rank(b));
  const firstDown = inOrder.findIndex(isDown);

  // Each card glides from where it was.
  const list = useRef<HTMLUListElement>(null);
  const tops = useRef(new Map<string, number>());
  const order = inOrder.map((i) => i.key).join() + firstDown;
  useLayoutEffect(() => {
    const before = tops.current;
    const now = new Map<string, number>();
    for (const el of list.current?.querySelectorAll<HTMLElement>("[data-key]") ?? []) {
      const key = el.dataset.key!;
      now.set(key, el.offsetTop);
      const from = before.get(key);
      if (from === undefined || from === el.offsetTop || wantsLessMotion()) continue;
      el.animate({ transform: [`translateY(${from - el.offsetTop}px)`, "none"] }, { duration: 320, easing: EASE });
    }
    tops.current = now;
  }, [order]);

  return (
    <ul ref={list} className="relative space-y-2 rounded-2xl bg-white p-3">
      {inOrder.map((i, n) => {
        const meal = (i.made ?? i.missed)!;
        const card = { ...says(keyOf(i)), onSay: (say: Say) => onSay(meal, say), onOpen: () => onOpen(meal) };
        return (
          <li key={i.key} data-key={i.key}>
            {n === firstDown && <h3 className={`${n ? "pt-3 " : ""}pb-2 text-[15px] leading-5 font-medium text-ink`}>Claude won’t plan these again</h3>}
            {i.made ? <MadeCard meal={i.made} often={i.often} {...card} /> : <MissedCard meal={i.missed!} times={i.times} {...card} />}
          </li>
        );
      })}
    </ul>
  );
}
