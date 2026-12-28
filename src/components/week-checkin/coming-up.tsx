"use client";

import { useRef, useState } from "react";
import { Coffee, Croissant, Pencil, Salad, Utensils, Zap, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";
import { DAY_MARKS, MARKS, dayLabel, isMarked, type DayMark, type DayPlan, type Days } from "@/lib/plan/coming-up";
import { Fold } from "./fold";
import { fieldTitle } from "./styles";

const LOOK: Record<DayMark, { Icon: LucideIcon; color: string }> = {
  busy: { Icon: Zap, color: "bg-blush" },
  coffee: { Icon: Coffee, color: "bg-peach" },
  breakfast: { Icon: Croissant, color: "bg-honey" },
  lunch: { Icon: Salad, color: "bg-sage" },
  dinner: { Icon: Utensils, color: "bg-lilac" },
};
const NOTHING: DayPlan = { marks: [], note: "" };
const BLANKS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Props = {
  /** The seven dates, or null until it's known which week comes next. */
  week: string[] | null;
  days: Days;
  onDay(iso: string, plan: DayPlan): void;
  calendar: boolean;
  onCalendar(): void;
};

/** The week ahead as seven days. Tapping one opens what to say about it right underneath, and the day keeps its colour and icons. */
export function ComingUp({ week, days, onDay, calendar, onCalendar }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  // Stays filled in while it folds shut.
  const [shown, setShown] = useState<string | null>(null);
  const plan = (shown && days[shown]) || NOTHING;

  const tap = (iso: string) => {
    setOpen(open === iso ? null : iso);
    setShown(iso);
  };
  const toggle = (mark: DayMark) => shown && onDay(shown, { ...plan, marks: MARKS.filter((m) => (m === mark) !== plan.marks.includes(m)) });

  return (
    <div className="rounded-[24px] bg-white px-3 pt-3 pb-1">
      <div role="group" aria-label="The week ahead" className="grid grid-cols-7">
        {week
          ? week.map((iso) => <Day key={iso} iso={iso} plan={days[iso] ?? NOTHING} open={open === iso} onClick={() => tap(iso)} />)
          : BLANKS.map((d) => <span key={d} aria-hidden className="h-[84px]" />)}
      </div>

      <Fold id="coming-day" open={open !== null}>
        {shown && (
          <div className="px-2 pt-4 pb-2">
            <h3 className={fieldTitle}>{dayLabel(shown, { weekday: "long", month: "long", day: "numeric" })}</h3>
            <DaySays key={shown} iso={shown} plan={plan} onToggle={toggle} onNote={(note) => onDay(shown, { ...plan, note })} />
          </div>
        )}
      </Fold>

      <button type="button" role="switch" aria-checked={calendar} aria-label="Sync your calendar" aria-describedby="calendar-hint" onClick={onCalendar} className="flex w-full items-center gap-4 rounded-xl px-2 py-3 text-left text-ink focus-visible:outline-2 focus-visible:outline-ink">
        <span className="min-w-0 flex-1">
          <span className={clsx(fieldTitle, "block")}>Sync your calendar</span>
          <span id="calendar-hint" className="mt-0.5 block text-[13px] leading-5 text-secondary">Uses the calendar connected in Claude</span>
        </span>
        <span aria-hidden className={clsx("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 motion-reduce:transition-none", calendar ? "bg-fig" : "bg-ink/15")}>
          <span className={clsx("size-6 rounded-full bg-white transition-transform duration-200 motion-reduce:transition-none", calendar && "translate-x-5")} />
        </span>
      </button>
    </div>
  );
}

type SaysProps = { iso: string; plan: DayPlan; onToggle(mark: DayMark): void; onNote(note: string): void };

/** What's on that day. The quick answers need nothing more; Other is for words of her own, apart from them (Ellie, Dec 28). */
function DaySays({ iso, plan, onToggle, onNote }: SaysProps) {
  const [writing, setWriting] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const day = dayLabel(iso, { weekday: "long" });
  const pill = "flex h-11 items-center gap-2 rounded-btn px-3.5 text-[15px] leading-5 font-medium whitespace-nowrap text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink";
  return (
    <>
      <div role="group" aria-label={`What's on ${day}`} className="mt-3 grid grid-cols-2 gap-2 max-[359px]:grid-cols-1">
        {MARKS.map((m) => {
          const { Icon, color } = LOOK[m];
          const on = plan.marks.includes(m);
          return (
            <button key={m} type="button" aria-pressed={on} onClick={() => onToggle(m)} className={clsx(pill, on ? color : "bg-card")}>
              <Icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
              {DAY_MARKS[m].label}
            </button>
          );
        })}
        <button
          type="button"
          aria-expanded={writing || plan.note !== ""}
          onClick={() => {
            // What's written is never lost to a tap: with words in it, this only goes to them.
            if (plan.note) return field.current?.focus();
            setWriting(!writing);
          }}
          className={clsx(pill, writing || plan.note ? "bg-bloom" : "bg-card")}
        >
          <Pencil aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
          Other
        </button>
      </div>
      {(writing || plan.note !== "") && (
        <textarea
          ref={field}
          autoFocus={writing}
          aria-label={`Notes for ${day}`}
          placeholder="What’s going on?"
          rows={1}
          value={plan.note}
          onChange={(e) => {
            // Emptied while writing, it stays open.
            setWriting(true);
            onNote(e.target.value);
          }}
          className="mt-2 block min-h-11 w-full resize-none rounded-btn bg-card px-3.5 py-2.5 text-[15px] leading-6 text-ink [field-sizing:content] placeholder:text-secondary focus:outline-2 focus:outline-ink"
        />
      )}
    </>
  );
}

function Day({ iso, plan, open, onClick }: { iso: string; plan: DayPlan; open: boolean; onClick(): void }) {
  const said = [...plan.marks.map((m) => DAY_MARKS[m].label), plan.note.trim()].filter(Boolean).join(", ");
  const icons = [...plan.marks.map((m) => LOOK[m].Icon), ...(plan.note.trim() ? [Pencil] : [])];
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="coming-day"
      aria-label={dayLabel(iso, { weekday: "long", month: "long", day: "numeric" }) + (said && `: ${said}`)}
      onClick={onClick}
      className="rounded-btn px-0.5 focus-visible:outline-2 focus-visible:outline-ink"
    >
      {/* The colour stops short of the button's edges, so neighbours stay apart and the tap doesn't shrink. */}
      <span
        className={clsx(
          "flex h-[84px] flex-col items-center rounded-btn pt-2.5",
          open ? "bg-fig text-white" : isMarked(plan) ? [plan.marks[0] ? LOOK[plan.marks[0]].color : "bg-card", "text-ink"] : "text-ink",
        )}
      >
        <span className={clsx("text-[13px] leading-5", !open && !isMarked(plan) && "text-secondary")}>{dayLabel(iso, { weekday: "short" })}</span>
        <span className="text-[17px] leading-6 font-medium tabular-nums">{Number(iso.slice(8))}</span>
        {/* Two fit; a third would crowd the day, and opening it shows them all. */}
        <span aria-hidden className="mt-1 flex gap-0.5">
          {icons.slice(0, 2).map((Icon, i) => <Icon key={i} size={14} strokeWidth={1.75} />)}
        </span>
      </span>
    </button>
  );
}
