"use client";

import { useState } from "react";
import type { NoMore } from "@/lib/plan/checkin";
import type { Verdict } from "@/lib/plan/types";
import { AgainSwitch } from "./again-switch";

/** What saying yes or no to a dish leaves behind, given how it got on the list. Null leaves it to its stars. */
export function verdictFor(d: NoMore, no: boolean): Verdict | null {
  const lowStars = d.rating !== null && d.rating <= 2;
  // Put back on, it keeps the reasons she gave.
  if (no) return d.byStars ? null : { verdict: "no", reasons: d.reasons, note: d.note };
  return lowStars ? { verdict: "again", reasons: [], note: "" } : null;
}

/**
 * Every dish Claude is told not to plan, so a "No more" can be changed after its meal has left Last week. A dish switched to
 * See again stays where it is until the list is opened again, so a tap that was a mistake can be taken back.
 */
export function NoMoreList({ dishes, onJudge }: { dishes: NoMore[]; onJudge(d: NoMore, no: boolean): Promise<void> }) {
  const [listed] = useState(dishes);
  const [again, setAgain] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const flip = (d: NoMore, no: boolean) => {
    const set = (on: boolean) => setAgain((all) => (on ? [...new Set([...all, d.key])] : all.filter((k) => k !== d.key)));
    setFailed(false);
    set(!no);
    onJudge(d, no).catch(() => {
      set(no);
      setFailed(true);
    });
  };
  if (!listed.length) return <p className="text-[15px] leading-6 text-secondary">Nothing here. Meals you say No more to show up here.</p>;
  return (
    <>
      <ul data-no-more-list className="flex flex-col gap-2">
        {listed.map((d) => {
          const why = [d.byStars && `You gave it ${d.rating} ${d.rating === 1 ? "star" : "stars"}`, ...d.reasons, d.note && `“${d.note}”`].filter(Boolean).join(" · ");
          return (
            <li key={d.key} className="rounded-xl bg-card p-3">
              <p className="px-1 text-[17px] leading-6 font-semibold tracking-[-0.01em] text-ink [overflow-wrap:anywhere]">{d.title}</p>
              {why && <p className="line-clamp-3 px-1 text-[13px] leading-5 text-secondary [overflow-wrap:anywhere]">{why}</p>}
              <div className="mt-3">
                <AgainSwitch title={d.title} no={!again.includes(d.key)} onChange={(no) => flip(d, no)} />
              </div>
            </li>
          );
        })}
      </ul>
      <p role="status" className="text-[13px] leading-5 text-secondary">{failed && <span className="mt-2 block">Couldn’t save that. Try again.</span>}</p>
    </>
  );
}
