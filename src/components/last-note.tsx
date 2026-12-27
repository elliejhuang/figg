import type { LastNote } from "@/lib/plan/types";

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** What she wrote the last time she made it, with the day. */
export function DatedNote({ note, className = "" }: { note: LastNote; className?: string }) {
  return (
    <p data-last-note className={`text-[15px] leading-[22px] whitespace-pre-line [overflow-wrap:anywhere] text-ink ${className}`}>
      <span className="text-fig">{day(note.date)}:</span> {note.text}
    </p>
  );
}

/** Her notes to read, not change: the recipe's own, then last time's. Nothing when there are none. */
export function Notes({ recipe, last, className = "" }: { recipe?: string | null; last?: LastNote | null; className?: string }) {
  if (!recipe && !last) return null;
  return (
    <section data-notes aria-label="Notes" className={className}>
      <h3 className="mb-0.5 text-[13px] leading-5 text-fig">Notes to yourself</h3>
      {recipe && <p className="text-[15px] leading-[22px] whitespace-pre-line [overflow-wrap:anywhere] text-ink">{recipe}</p>}
      {last && <DatedNote note={last} className={recipe ? "mt-1" : ""} />}
    </section>
  );
}
