import type { LastNote as Note } from "@/lib/plan/types";

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** What she wrote for next time, shown when next time comes. */
export function LastNote({ note, className = "" }: { note: Note; className?: string }) {
  return (
    <p data-last-note className={`text-[15px] leading-5 [overflow-wrap:anywhere] text-ink ${className}`}>
      <span className="block text-[13px] leading-5 text-fig">Your note from {day(note.date)}</span>
      {note.text}
    </p>
  );
}
