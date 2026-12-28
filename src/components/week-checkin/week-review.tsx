"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { importWeekAction } from "@/lib/plan/actions";
import { COPY_TITLE, endTrip, tripStore } from "@/lib/plan/claude-trip";
import { dayTotals, parseWeek, withSavedNumbers } from "@/lib/plan/format";
import { sheet } from "./styles";
import { PERIOD_LABEL, type SavedNumbers } from "@/lib/plan/types";

function weekday(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function within(value: number, target: number | undefined, tolerance: number) {
  return target === undefined || Math.abs(value - target) <= target * tolerance;
}

/**
 * What's in Claude's reply, and Add to plan. The button stays in sight at the bottom of whatever scrolls, so a long week
 * never has to be scrolled past. `onPage` puts the words on a white card of their own, for the purple page. `saved` is Figg's own numbers for the day totals; null while they load.
 */
export function WeekReview({ reply, saved, onPage, onAdded }: { reply: string; onPage?: boolean; saved: SavedNumbers[] | null; onAdded?(): void }) {
  const router = useRouter();
  const parsed = useMemo(() => (reply.trim() ? parseWeek(reply) : null), [reply]);
  const [failed, setFailed] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();
  if (!parsed) return null;

  // The box opens while her own message is still on the clipboard, so it's an easy one to paste by mistake.
  if (reply.trimStart().startsWith(COPY_TITLE)) {
    return <p className={clsx("mt-3 text-[15px] leading-6 text-warn", onPage && sheet)}>That&apos;s your message to Claude. Paste it into Claude, then paste the reply here.</p>;
  }

  if (!parsed.ok) {
    return (
      <ul className={clsx("mt-3 space-y-1 text-[15px] leading-6 text-warn", onPage && sheet)}>
        {parsed.errors.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    );
  }

  const { week, warnings } = parsed;
  function save() {
    setFailed([]);
    startSaving(async () => {
      const r = await importWeekAction(reply);
      if (!r.ok) return setFailed(r.errors);
      endTrip(tripStore());
      router.push("/");
      onAdded?.();
    });
  }

  return (
    // Not in one box together: the button sticks for as long as anything around it is on screen, the paste box included.
    <>
      <div className={clsx("mt-3", onPage && sheet)}>
        <h2 className="text-[15px] leading-6 font-medium">
          Week of {weekday(week.week_of)} · {week.meals.length} meals
        </h2>
        {week.notes && <p className="mt-1 text-[15px] leading-6 text-secondary">{week.notes}</p>}
        {warnings.length > 0 && (
          <ul className="mt-3 space-y-1 text-[13px] leading-5 text-warn">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <ul className="mt-3 divide-y divide-rule">
          {dayTotals(withSavedNumbers(week, saved ?? [])).map((d) => {
            const dayMeals = week.meals.filter((m) => m.date === d.date);
            const onTarget = within(d.calories, week.targets.calories, 0.1) && (week.targets.protein_g === undefined || d.protein >= week.targets.protein_g * 0.95);
            return (
              <li key={d.date} className="py-3">
                <p className="text-[15px] leading-6 font-medium">{weekday(d.date)}</p>
                {/* On its own line: beside the day, neither fits on a phone. */}
                <p className={clsx("text-[13px] leading-5 tabular-nums", onTarget ? "text-secondary" : "text-warn", saved === null && "invisible")}>
                  {Math.round(d.calories)} kcal · {Math.round(d.protein)} g protein · {Math.round(d.fat)} g fat · {Math.round(d.fiber)} g fiber
                </p>
                <p className="mt-1 text-[13px] leading-5 text-secondary">{dayMeals.map((m) => `${PERIOD_LABEL[m.period]}: ${m.title}`).join(" · ")}</p>
              </li>
            );
          })}
        </ul>
        {week.groceries.length > 0 && (
          <p className="mt-3 text-[13px] leading-5 text-secondary">
            {week.groceries.length} grocery {week.groceries.length === 1 ? "item goes" : "items go"} into a new list.
          </p>
        )}
      </div>
      <div className={clsx("sticky bottom-0 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]", !onPage && "bg-white")}>
        {failed.length > 0 && (
          <ul role="alert" className="mb-3 space-y-1 text-[13px] leading-5 text-warn">
            {failed.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}
        <button type="button" onClick={save} disabled={saving} className="h-14 w-full rounded-btn bg-fig text-[17px] font-semibold text-white hover:opacity-90 disabled:opacity-60">
          {saving ? "Adding…" : "Add to plan"}
        </button>
      </div>
    </>
  );
}
