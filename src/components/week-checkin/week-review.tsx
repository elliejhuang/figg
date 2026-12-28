"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { importWeekAction } from "@/lib/plan/actions";
import { endTrip, tripStore } from "@/lib/plan/claude-trip";
import { dayTotals, parseWeek } from "@/lib/plan/format";
import { PERIOD_LABEL } from "@/lib/plan/types";

function weekday(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function within(value: number, target: number | undefined, tolerance: number) {
  return target === undefined || Math.abs(value - target) <= target * tolerance;
}

/**
 * What's in Claude's reply, and Add to plan. The button stays in sight at the bottom of whatever scrolls, so a long week
 * never has to be scrolled past.
 */
export function WeekReview({ reply, onAdded }: { reply: string; onAdded?(): void }) {
  const router = useRouter();
  const parsed = useMemo(() => (reply.trim() ? parseWeek(reply) : null), [reply]);
  const [failed, setFailed] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();
  if (!parsed) return null;

  if (!parsed.ok) {
    return (
      <ul className="mt-3 space-y-1 text-[15px] leading-6 text-warn">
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
    <div className="mt-5">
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
        {dayTotals(week).map((d) => {
          const dayMeals = week.meals.filter((m) => m.date === d.date);
          const onTarget = within(d.calories, week.targets.calories, 0.1) && (week.targets.protein_g === undefined || d.protein >= week.targets.protein_g * 0.95);
          return (
            <li key={d.date} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] leading-6 font-medium">{weekday(d.date)}</span>
                <span className={clsx("text-[13px] leading-5 tabular-nums", onTarget ? "text-secondary" : "text-warn")}>
                  {Math.round(d.calories)} kcal · {Math.round(d.protein)} g protein · {Math.round(d.fat)} g fat · {Math.round(d.fiber)} g fiber
                </span>
              </div>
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
      <div className="sticky bottom-0 bg-white pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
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
    </div>
  );
}
