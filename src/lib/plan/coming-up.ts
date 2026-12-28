/**
 * "Coming up" on Plan next week: what she knows about the days ahead, and what Claude hears about it.
 * Ellie, Dec 28: "have like a calendar view of the next week and be like, do you know of any upcoming things that we should
 * be aware of?", with a way to say "I'm getting coffee this day, or this is going to be a really busy day. I need something
 * super quick". Pure, so it can be unit-tested.
 */

/** Each mark, its name on the page, and what it asks of the day's meals. */
export const DAY_MARKS = {
  busy: { label: "Super busy", means: "really busy, so only super quick meals (10 minutes or less) or leftovers" },
  coffee: { label: "Coffee out", means: "getting coffee out, so leave room for a drink and a small treat" },
  breakfast: { label: "Breakfast out", means: "eating breakfast out, so don't plan breakfast" },
  lunch: { label: "Lunch out", means: "eating lunch out, so don't plan lunch" },
  dinner: { label: "Dinner out", means: "eating dinner out, so don't plan dinner" },
} as const;
export type DayMark = keyof typeof DAY_MARKS;
export const MARKS = Object.keys(DAY_MARKS) as DayMark[];
export type DayPlan = { marks: DayMark[]; note: string };
/** By date, YYYY-MM-DD, so what she says about one week never turns up in the next. */
export type Days = Record<string, DayPlan>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);

export function addDays(iso: string, n: number): string {
  const d = noon(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The seven days being planned: from the coming Monday (today, if it's Monday), or the week after a plan that already covers it. */
export function weekAhead(today: string, planned?: string | null): string[] {
  const monday = (iso: string) => addDays(iso, (8 - noon(iso).getUTCDay()) % 7);
  let start = monday(today);
  if (planned && DATE.test(planned) && planned >= start) start = monday(addDays(planned, 1));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export const dayLabel = (iso: string, parts: Intl.DateTimeFormatOptions = { weekday: "long", month: "short", day: "numeric" }) =>
  noon(iso).toLocaleDateString("en-US", { ...parts, timeZone: "UTC" });

export const isMarked = (d: DayPlan | undefined) => Boolean(d && (d.marks.length || d.note.trim()));

/** One day changed. Days with nothing said are dropped, and so are the ones before this week. */
export function setDay(days: Days, week: string[], iso: string, plan: DayPlan): Days {
  const kept = Object.entries({ ...days, [iso]: plan }).filter(([day, d]) => day >= week[0] && (d.marks.length > 0 || d.note !== ""));
  return Object.fromEntries(kept);
}

export function reviveDays(v: unknown): Days {
  if (!v || typeof v !== "object") return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>).flatMap(([day, d]) => {
      if (!DATE.test(day) || !d || typeof d !== "object") return [];
      const { marks, note } = d as Partial<Record<keyof DayPlan, unknown>>;
      const plan: DayPlan = { marks: MARKS.filter((m) => Array.isArray(marks) && marks.includes(m)), note: typeof note === "string" ? note : "" };
      return isMarked(plan) ? [[day, plan]] : [];
    }),
  );
}

/** The lines Claude gets. Nothing at all when there's nothing to say, so Claude picks the week as before. */
export function comingUpLines(days: Days, week: string[], calendar: boolean): string[] {
  const marked = week.filter((iso) => isMarked(days[iso]));
  if (!marked.length && !calendar) return [];
  const out = [`Coming up in the week to plan (${dayLabel(week[0])} to ${dayLabel(week[6])}):`];
  for (const iso of marked) {
    const { marks, note } = days[iso];
    out.push(`- ${dayLabel(iso)}: ${[...marks.map((m) => DAY_MARKS[m].means), note.trim().replace(/\s*\n+\s*/g, " / ")].filter(Boolean).join("; ")}`);
  }
  if (marked.some((iso) => days[iso].marks.some((m) => m !== "busy"))) {
    out.push("On days I'm eating or drinking out, the meals you plan can come in under the daily targets.");
  }
  if (calendar) {
    out.push(
      `Before you plan, look at my calendar for ${marked.length ? "those seven days" : "that week"} with your calendar connector. Only read it, don't change anything. ` +
        "Give packed days super quick meals or leftovers, and skip a meal I'm already eating out. What I wrote above wins if they disagree. " +
        "In the overview, say which days you changed because of it. Don't put event names, people or places in the JSON. If you can't see my calendar, say so in the overview and plan without it.",
    );
  }
  return out;
}
