"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EASE, wantsLessMotion } from "@/lib/motion/curves";
import { dishOf, type MadeMeal, type MissedMeal } from "@/lib/plan/checkin";
import { AgainSwitch } from "./again-switch";
import { MadeCard, MissedCard } from "./made-card";

type Item = { key: string; made?: MadeMeal; missed?: MissedMeal };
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
  onRemove(id: number): void;
}) {
  // A card waits for its switch to finish moving before it goes to its new place.
  const said = [...no].sort().join("\n");
  const [placed, setPlaced] = useState(said);
  useEffect(() => {
    const t = setTimeout(() => setPlaced(said), 260);
    return () => clearTimeout(t);
  }, [said]);
  const down = new Set(placed.split("\n"));

  const items: Item[] = [...made.map((m) => ({ key: `made${m.id}`, made: m })), ...missed.map((m) => ({ key: `missed${m.id}`, missed: m }))];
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
            {n === firstDown && <h3 className={`${n ? "pt-3 " : ""}px-1 pb-2 text-[15px] leading-5 font-medium text-ink`}>Claude won’t plan these again</h3>}
            {i.made ? <MadeCard meal={i.made} foot={foot} onOpen={() => onOpen(meal)} onRemove={() => onRemove(meal.id)} /> : <MissedCard meal={i.missed!} foot={foot} onOpen={() => onOpen(meal)} />}
          </li>
        );
      })}
    </ul>
  );
}
