"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { CookingPot, Plus, RotateCw, Star, Undo2, type LucideIcon } from "lucide-react";
import { FigPhoto } from "@/components/fig";
import { Plate } from "@/components/plate";
import { RecipeImage } from "@/components/recipe-image";
import { NotMade, Stars } from "@/components/week-checkin/made-card";
import { EASE, wantsLessMotion } from "@/lib/motion/curves";
import { TabFig } from "./tab-fig";
import { useSlidingPill } from "@/lib/motion/use-sliding-pill";
import { plateFor } from "@/lib/plates";
import { PERIOD_COLOR, PERIOD_LABEL, type DeckMeal } from "@/lib/plan/types";

const TABS = [
  { key: "todo", label: "Make" },
  { key: "history", label: "History" },
] as const;
export type WeekTab = (typeof TABS)[number]["key"];

/** Ellie, Dec 26: "split the top tab into make, and then history". */
export function WeekTabs({ tab, onTab, skipped, plan, children }: {
  tab: WeekTab;
  onTab(t: WeekTab): void;
  /** How many meals are skipped this week. */
  skipped: number;
  /** What Make shows. */
  plan: ReactNode;
  /** What History shows. */
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const historyLabel = useRef<HTMLSpanElement>(null);
  useSlidingPill(track, slider, tab);

  // The pill says which way; the list only fades in, so nothing in it is moving when a thumb reaches for it.
  const shownTab = useRef(tab);
  useLayoutEffect(() => {
    if (shownTab.current === tab) return;
    shownTab.current = tab;
    panel.current?.querySelector(`#week-panel-${tab}`)?.animate({ opacity: [0, 1] }, { duration: 200, easing: EASE });
  }, [tab]);

  // A skipped card folds away; the word History answers, so it's clear where the meal went. Made it has its own ending.
  const skippedBefore = useRef(skipped);
  useLayoutEffect(() => {
    const more = skipped > skippedBefore.current;
    skippedBefore.current = skipped;
    if (more && !wantsLessMotion()) historyLabel.current?.animate({ transform: ["none", "scale(1.15)", "none"] }, { duration: 320, easing: "ease-out" });
  }, [skipped]);

  return (
    <div ref={panel}>
      <div
        ref={track}
        role="tablist"
        aria-label="This week's meals"
        className="relative isolate mt-7 flex rounded-btn bg-lilac px-[3px]"
        onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!by) return;
          e.preventDefault();
          const to = TABS[(TABS.findIndex((t) => t.key === tab) + by + TABS.length) % TABS.length].key;
          onTab(to);
          document.getElementById(`week-tab-${to}`)?.focus();
        }}
      >
        <span ref={slider} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`week-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={tab === t.key ? `week-panel-${t.key}` : undefined}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => onTab(t.key)}
            // The whole 44px takes the tap; the white part sits 3px inside it, as on Ingredients and Steps.
            className="relative flex h-11 flex-1 items-center rounded-btn text-[15px] leading-5 font-medium focus-visible:outline-ink"
          >
            <span data-pill={t.key} className={clsx("flex h-[38px] flex-1 items-center justify-center rounded-[11px] transition-colors duration-150", tab === t.key ? "bg-white text-ink" : "text-fig")}>
              <span ref={t.key === "history" ? historyLabel : undefined} className="inline-block">{t.label}</span>
            </span>
          </button>
        ))}
        <TabFig eaten={tab === "history"} />
      </div>
      {/* Out of sight, not removed: a card that was just skipped is still sliding away, and only then says so. It keeps its
          width too, or every card would measure its height again on the way back. */}
      <div role="tabpanel" id="week-panel-todo" aria-labelledby="week-tab-todo" inert={tab !== "todo"} className={tab === "todo" ? undefined : "invisible h-0 overflow-hidden"}>
        {plan}
      </div>
      {tab !== "todo" && (
        <div role="tabpanel" id={`week-panel-${tab}`} aria-labelledby={`week-tab-${tab}`}>
          {children}
        </div>
      )}
    </div>
  );
}

const utc = (iso: string, o: Intl.DateTimeFormatOptions) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
};
export const weekday = (iso: string) => utc(iso, { weekday: "long" });
const slot = (m: DeckMeal) => `${weekday(m.date)} ${PERIOD_LABEL[m.period].toLowerCase()}`;

const btn = "h-11 rounded-btn px-4 text-[15px] leading-5 font-medium focus-visible:outline-ink";
const heading = "px-1 text-[13px] leading-5 font-medium text-secondary";
const quiet = `${btn} bg-card text-ink hover:bg-[#e9e9ee]`;

/**
 * One meal as a small card, in the colours and with the plate it has on Make (Ellie, Dec 30: "we should have the plates and
 * like the edited photo in it", the day "above as like a little label"). One that wasn't made is gray, and says so.
 */
function Row({ meal, when, onOpen, rating, children }: { meal: DeckMeal; when: string; onOpen(): void; rating?: ReactNode; children: ReactNode }) {
  const made = meal.status === "done";
  const swapped = meal.status === "swapped";
  return (
    <li data-history={made ? "made" : meal.status} className={clsx("relative rounded-[24px] p-4 max-[359px]:p-3", !made && "bg-card")} style={made ? { backgroundColor: PERIOD_COLOR[meal.period] } : undefined}>
      {/* The whole card opens the recipe; what's in it that does something else sits above this. */}
      <button type="button" onClick={onOpen} aria-label={`${meal.title}, ${when}`} className="absolute inset-0 rounded-[24px] hover:bg-black/[0.03] focus-visible:outline-2 focus-visible:outline-ink" />
      <div className="pointer-events-none flex items-center gap-3 max-[359px]:gap-2">
        <span aria-hidden data-row-photo={meal.id} className={clsx("relative isolate size-16 shrink-0 overflow-hidden rounded-full max-[359px]:size-12", !made && "opacity-60 grayscale")}>
          <Plate name={plateFor({ id: meal.recipeId, plate: meal.plate })}>{meal.imageUrl ? <RecipeImage src={meal.imageUrl} sizes="64px" draggable={false} crop={meal.crop ?? undefined} /> : <FigPhoto />}</Plate>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-h-5 items-center justify-between gap-2">
            <span className={clsx("min-w-0 text-[13px] leading-5 font-medium", made ? "text-fig" : "text-secondary")}>{when}</span>
            {rating || (!made && <NotMade swapped={swapped} />)}
          </div>
          <span className="line-clamp-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] text-ink [overflow-wrap:anywhere]">{meal.title}</span>
          {meal.variant && <span className="line-clamp-2 text-[13px] leading-5 text-ink [overflow-wrap:anywhere]">{meal.variant}</span>}
          {meal.status === "skipped" && meal.note && <span data-skip-why className="block text-[13px] leading-5 text-secondary">{meal.note}</span>}
          {swapped && <span className="line-clamp-2 text-[13px] leading-5 text-secondary [overflow-wrap:anywhere]">{meal.swappedFor ?? "Something else"} instead</span>}
        </div>
      </div>
      <div data-history-actions className="relative mt-3 flex gap-2 max-[359px]:gap-1.5">{children}</div>
    </li>
  );
}

/**
 * Something to do with a meal: a tile with an icon, like the ones under a swiped card (Ellie, Dec 31: "should have icons and
 * look more like action items"). The main one is fig purple. On the smallest phones the icon goes on top, so three still fit.
 */
function Act({ Icon, main, onGray, children, ...rest }: { Icon: LucideIcon; main?: boolean; /** On a gray card. */ onGray?: boolean; children: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={clsx(
        "flex h-11 min-w-0 flex-auto items-center justify-center gap-1.5 rounded-xl px-2 text-[14px] leading-4 font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50 max-[359px]:h-14 max-[359px]:flex-col max-[359px]:gap-1 max-[359px]:px-1 max-[359px]:text-[13px]",
        main ? "bg-fig text-white hover:opacity-90" : onGray ? "bg-strong text-ink hover:brightness-95" : "bg-white text-ink hover:bg-white/80",
      )}
    >
      <Icon aria-hidden size={16} strokeWidth={2} className={clsx("shrink-0", !main && "text-fig")} />
      {children}
    </button>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="px-6 py-12 text-center text-[15px] leading-6 text-secondary">{children}</p>;

const FIRST = 10; // meals from earlier weeks shown before "Show all"

/**
 * Ellie, Dec 26: "history can show both skipped and rated. The ones that say skip should just say like skipped instead of
 * the rating. And then you should be able to like remake them". This week first, then every week before it, newest first.
 */
export function History({ meals, earlier, today, busy, canUndoSwap, onOpen, onRate, onWheel, onAgain, onUndo }: {
  meals: DeckMeal[];
  earlier: DeckMeal[];
  today: string;
  /** One is being added to the plan. */
  busy: boolean;
  /** False once the meal that took its place has been made, skipped or swapped itself. */
  canUndoSwap(m: DeckMeal): boolean;
  onOpen(m: DeckMeal): void;
  onRate(m: DeckMeal): void;
  /** Ellie, Dec 30: "you should be able to add something to the wheel from your history if you forgot to". */
  onWheel(m: DeckMeal): void;
  onAgain(m: DeckMeal): void;
  onUndo(m: DeckMeal): void;
}) {
  const [all, setAll] = useState(false);
  if (!meals.length && !earlier.length) return <Empty>Nothing here yet. Meals you make or skip show up here.</Empty>;
  const row = (m: DeckMeal, when: string, thisWeek: boolean) => {
    const made = m.status === "done";
    const swapped = m.status === "swapped";
    // A skip can only be undone while its day is still ahead; after that, today is the way back.
    const undoable = thisWeek && !made && (swapped ? canUndoSwap(m) : m.date > today);
    return (
      <Row
        key={m.id}
        meal={m}
        when={when}
        onOpen={() => onOpen(m)}
        rating={
          made && !!m.rating && (
            <button type="button" onClick={() => onRate(m)} aria-label={`Change rating: ${m.title}`} className="pointer-events-auto relative -my-3 flex h-11 min-w-11 shrink-0 items-center justify-end rounded-sm focus-visible:outline-ink">
              <Stars rating={m.rating} />
            </button>
          )
        }
      >
        {made && !m.rating && <Act Icon={Star} main onClick={() => onRate(m)} aria-label={`Rate: ${m.title}`}>Rate</Act>}
        <Act Icon={made ? RotateCw : CookingPot} main={!made} disabled={busy} onClick={() => onAgain(m)}>{made ? "Make again" : "Make today"}</Act>
        {made && !m.inRotation && <Act Icon={Plus} onClick={() => onWheel(m)} aria-label={`Add to your wheel: ${m.title}`}>Add to wheel</Act>}
        {undoable && <Act Icon={Undo2} onGray onClick={() => onUndo(m)}>{swapped ? "Undo swap" : "Undo skip"}</Act>}
      </Row>
    );
  };
  const shown = all ? earlier : earlier.slice(0, FIRST);
  return (
    <>
      {meals.length > 0 && (
        <section aria-label="This week" className="mt-6">
          <h2 className={heading}>This week</h2>
          <ul className="mt-2 space-y-2">{meals.map((m) => row(m, slot(m), true))}</ul>
        </section>
      )}
      {earlier.length > 0 && (
        <section aria-label="Earlier weeks" className="mt-6">
          <h2 className={heading}>Earlier weeks</h2>
          <ul className="mt-2 space-y-2">{shown.map((m) => row(m, `${utc(m.date, { month: "short", day: "numeric" })} · ${PERIOD_LABEL[m.period]}`, false))}</ul>
          {shown.length < earlier.length && (
            <button type="button" onClick={() => setAll(true)} className={`${quiet} mt-2 w-full`}>
              Show all {earlier.length}
            </button>
          )}
        </section>
      )}
    </>
  );
}
