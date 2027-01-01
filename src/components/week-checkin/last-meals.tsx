"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EASE, wantsLessMotion } from "@/lib/motion/curves";
import { dishOf, type MadeMeal, type MissedMeal } from "@/lib/plan/checkin";
import { AgainSwitch } from "./again-switch";
import { MadeCard, MissedCard } from "./made-card";

type Item = { key: string; made?: MadeMeal; missed?: MissedMeal; /** Every time it was made, for leaving it out. */ ids: number[]; often?: string; times: number };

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
    if (!made.length) return { key: `missed:${dish}`, missed: missed[0], ids: [], times: missed.filter((m) => !m.swappedFor === !missed[0].swappedFor).length };
    const shown = made.find((m) => m.rating) ?? made[0];
    const skips = missed.filter((m) => !m.swappedFor);
    const skipped = skips.length;
    const why = skips.find((m) => m.why)?.why;
    const often = [made.length > 1 && `Made ${made.length}×`, skipped > 0 && `${made.length > 1 ? "skipped" : "Skipped"} ${skipped > 1 ? `${skipped}×` : "once"}${why ? ` (${why.toLowerCase()})` : ""}`].filter(Boolean).join(", ");
    return { key: `made:${dish}`, made: { ...shown, title: shown.dish ?? shown.title }, ids: made.map((m) => m.id), often: often || undefined, times: made.length };
  });
}
/** The best first, then what has no stars, then what wasn't made. */
const rank = (i: Item) => (i.made ? -(i.made.rating ?? 0) : 1);

/**
 * Last week's meals. Each says whether Claude should plan it again, going by its stars until she says otherwise, and the ones
 * it shouldn't sit together at the bottom (Ellie, Dec 31: "sort it with no more at the bottom").
 */
export function LastMeals({ made, missed, no, onJudge, onOpen, onRemove }: {
  made: MadeMeal[];
  missed: MissedMeal[];
  /** Dishes not to plan again, by `dishOf`. */
  no: Set<string>;
  onJudge(meal: MadeMeal | MissedMeal, no: boolean): void;
  onOpen(meal: MadeMeal | MissedMeal): void;
  onRemove(ids: number[]): void;
}) {
  // A card waits for its switch to finish moving before it goes to its new place.
  const said = [...no].sort().join("\n");
  const [placed, setPlaced] = useState(said);
  useEffect(() => {
    const t = setTimeout(() => setPlaced(said), 260);
    return () => clearTimeout(t);
  }, [said]);
  const down = new Set(placed.split("\n"));

  const items = byDish(made, missed);
  const isDown = (i: Item) => down.has(dishOf((i.made ?? i.missed)!));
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
        const foot = <AgainSwitch title={meal.title} no={no.has(dishOf(meal))} onChange={(next) => onJudge(meal, next)} />;
        return (
          <li key={i.key} data-key={i.key}>
            {n === firstDown && <h3 className={`${n ? "pt-3 " : ""}pb-2 text-[15px] leading-5 font-medium text-ink`}>Claude won’t plan these again</h3>}
            {i.made ? <MadeCard meal={i.made} often={i.often} foot={foot} onOpen={() => onOpen(meal)} onRemove={() => onRemove(i.ids)} /> : <MissedCard meal={i.missed!} times={i.times} foot={foot} onOpen={() => onOpen(meal)} />}
          </li>
        );
      })}
    </ul>
  );
}
