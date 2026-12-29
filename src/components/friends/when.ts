import { dayLabel } from "@/components/deck/format";

const DAY = 86_400_000;

/** "Today", "Yesterday", the weekday for the past week, then "Dec 12". Both are YYYY-MM-DD. */
export function when(date: string, today: string): string {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY);
  if (days >= -1 && days < 7) return dayLabel(date, today);
  const year = date.slice(0, 4) === today.slice(0, 4) ? undefined : ("numeric" as const);
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year, timeZone: "UTC" });
}

/** "2026-12-16", where this runs. Here as well as in use-today.ts, which the server can't call. */
export const dayOf = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
