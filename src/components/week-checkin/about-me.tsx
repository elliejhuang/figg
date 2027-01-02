"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { Activity, Bean, Bike, ChevronDown, Dumbbell, Flame, Footprints, Leaf, Moon, Mountain, Pencil, Scale, Soup, Zap, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";
import { ACTIVITY, ACTIVITY_MEANS, GOALS, deleteRecipe, putBackRecipes, shownRecipes, type CheckinState, type HistoryMeal, type MadeMeal, type NoMore, type WheelRecipe } from "@/lib/plan/checkin";
import { Fold } from "./fold";
import { History } from "./history";
import { ProfilePicture } from "../profile-picture";
import { NoMoreList } from "./no-more-list";
import { HealthRow, SyncedRow, UseHealth, useHealth } from "./health-row";
import { fieldTitle } from "./styles";

const SAGE = "bg-sage";

type Look = { Icon: LucideIcon; color: string };
/** Every goal has its own colour (Ellie, Dec 28: "make sure each is a diff color but still in color scheme"). */
const GOAL_LOOK: Record<(typeof GOALS)[number], Look> = {
  "Lose fat": { Icon: Flame, color: "bg-blush" },
  "Build muscle": { Icon: Dumbbell, color: "bg-plum" },
  "More energy": { Icon: Zap, color: "bg-honey" },
  Maintain: { Icon: Scale, color: "bg-bloom" },
  "Eat more plants": { Icon: Leaf, color: "bg-sage" },
  "Sleep better": { Icon: Moon, color: "bg-lilac" },
  "Gut health": { Icon: Bean, color: "bg-peach" },
  "Try new foods": { Icon: Soup, color: "bg-rose" },
};
const OTHER: Look = { Icon: Pencil, color: "bg-fern" };
const ACTIVITY_LOOK: Record<(typeof ACTIVITY)[number], Look> = {
  Light: { Icon: Footprints, color: SAGE },
  Moderate: { Icon: Bike, color: SAGE },
  Active: { Icon: Activity, color: SAGE },
  Intense: { Icon: Mountain, color: SAGE },
};

/*
 * Feedback r8: "still really cramped and not spacey enough ... find a design reference". The reference is Headspace's
 * choice screen from her inspiration folder: full-width rounded choices, 50pt tall and 15pt apart, 23pt from the edges.
 */
/** What each is called, where it's kept, and what its empty box suggests. */
const FOOD = [["Food I like", "prefs", "Meals, flavors, ingredients"], ["Food I avoid", "avoid", "Allergies, or things you just don’t like"]] as const;

const field = "flex w-full items-center gap-4 rounded-xl py-3.5 text-left text-ink";
const name = `block ${fieldTitle}`;
const tile = "flex min-h-14 w-full items-center gap-3.5 rounded-xl px-5 text-left text-[16px] leading-6 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ink";
const value = "block w-full border-0 bg-transparent p-0 text-[15px] leading-6 text-ink placeholder:text-secondary focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink rounded-sm";

/** A chosen goal or activity, on its folded field: a rounded rectangle, like the tile it was picked from (Ellie, Dec 27: "less pill-like"). */
function Tag({ look: { Icon, color }, children }: { look: Look; children: string }) {
  return (
    <span data-goal-tag className={clsx("inline-flex min-w-0 items-center gap-1.5 rounded-btn-sm py-1.5 pr-3 pl-2.5 text-[14px] leading-5 font-medium", color)}>
      <Icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
      <span className="truncate">{children}</span>
    </span>
  );
}

const GAP = 6; // px between tags

/** As many tags as fit on one line, then "+N more" only if some don't. */
function TagLine({ tags }: { tags: { text: string; look: Look }[] }) {
  const line = useRef<HTMLSpanElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(tags.length);
  const words = tags.map((t) => t.text).join("\n");

  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    const measure = () => {
      const widths = [...ruler.current!.children].map((c) => c.getBoundingClientRect().width);
      const more = widths.pop()!;
      const upTo = (n: number) => widths.slice(0, n).reduce((sum, w) => sum + w + GAP, -GAP);
      let n = widths.length;
      if (upTo(n) > el.clientWidth) while (n > 1 && upTo(n) + GAP + more > el.clientWidth) n--;
      // All of them don't fit, so at least one is counted in "more".
      setFit(upTo(widths.length) > el.clientWidth ? Math.min(n, Math.max(1, widths.length - 1)) : n);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [words]);

  return (
    <span ref={line} className="relative flex items-center" style={{ gap: GAP }}>
      {tags.slice(0, fit).map((t) => <Tag key={t.text} look={t.look}>{t.text}</Tag>)}
      {tags.length > fit && <span className="shrink-0 text-[14px] leading-5 whitespace-nowrap text-secondary">+{tags.length - fit} more</span>}
      {/* Every tag at its full width, unseen, to measure. */}
      <span aria-hidden className="pointer-events-none invisible absolute inset-0 overflow-hidden">
        <span ref={ruler} className="flex w-max flex-col items-start">
          {tags.map((t) => (
            <span key={t.text} className="shrink-0 py-1.5 pr-3 pl-[32px] text-[14px] leading-5 font-medium whitespace-nowrap">{t.text}</span>
          ))}
          <span className="shrink-0 text-[14px] leading-5 whitespace-nowrap">+{tags.length} more</span>
        </span>
      </span>
    </span>
  );
}

/** Nothing chosen, said out loud rather than left blank. */
function None({ children }: { children: string }) {
  return <span data-none className="text-[15px] leading-6 text-secondary">{children}</span>;
}

/** A choice on the account page, where every one is in view: smaller than a Tile, so they fit side by side. */
const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-btn px-3.5 text-[15px] leading-5 transition-colors duration-150";
function Chip({ look: { Icon, color }, on, children, ...rest }: { look: Look; on: boolean; children: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={clsx(chip, "focus-visible:outline-2 focus-visible:outline-ink", on ? [color, "font-medium"] : "bg-card text-secondary")}>
      <Icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
      {children}
    </button>
  );
}

/** A field that opens its choices underneath. Folded, what's chosen sits under its name. */
function PickRow({ id, label, chosen, count, children, startOpen = false }: { id: string; label: string; chosen?: React.ReactNode; /** How many are inside, beside the arrow. */ count?: number; /** Or given how many times it was opened, for what starts afresh each time. */ children: React.ReactNode | ((times: number) => React.ReactNode); startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [times, setTimes] = useState(0);
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { if (!open) setTimes((n) => n + 1); setOpen(!open); }} className="block w-full rounded-btn py-3.5 text-left text-ink focus-visible:outline-2 focus-visible:outline-ink">
        {/* The arrow stays level with the name; what's chosen has the whole row under them. */}
        <span className="flex items-center justify-between gap-4">
          <span className={name}>{label}</span>{" "}
          <span className="flex shrink-0 items-center gap-2">
            {count !== undefined && <span data-count className="text-[15px] leading-5 text-secondary tabular-nums">{count}</span>}
            <ChevronDown aria-hidden size={20} strokeWidth={1.75} className={clsx("shrink-0 text-secondary transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} />
          </span>
        </span>
        {!open && chosen && <span className="mt-2 block">{chosen}</span>}
      </button>
      <Fold id={id} open={open}>
        <div className="pt-1 pb-5">{typeof children === "function" ? children(times) : children}</div>
      </Fold>
    </div>
  );
}

const Dot = ({ on }: { on: boolean }) => <span aria-hidden className={clsx("size-5 shrink-0 rounded-full transition-colors duration-150", on ? "bg-fig" : "bg-ink/10")} />;

function Tile({ look: { Icon, color }, on, label, about, ...rest }: { look: Look; on: boolean; label: string; about?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={clsx(tile, on ? [color, "font-medium"] : "bg-card hover:bg-pill")}>
      <Icon aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
      <span className={clsx("min-w-0 flex-1", about && "py-3")}>
        <span className="block">{label}</span>
        {about && <span className="block text-[13px] leading-5 font-normal text-fig">{about}</span>}
      </span>
      <Dot on={on} />
    </button>
  );
}

/**
 * Feedback r6: "About me", one rounded box that drops open (white since Dec 27, on a purple page). Her fig is beside it. Goals, activity, weight and
 * food are the same kind of row; goals and activity open to icon tiles.
 */
export function AboutMe({ state, patch, bare = false, brief = false, made: recipes, noMore }: {
  state: CheckinState;
  patch(p: Partial<CheckinState>): void;
  /** Only the fields, straight on the page for Account, under her fig and name (Ellie, Dec 27: no label, no gray box, nothing to fold except the goals she hasn't picked). */
  bare?: boolean;
  /** Only goals and food, for a first visit: the rest can wait for Edit profile. */
  brief?: boolean;
  /** "Recipe history", which only Plan next week shows. */
  made?: { history: HistoryMeal[]; wheel: WheelRecipe[]; onEdit(m: MadeMeal): void; onOpen(r: MadeMeal | WheelRecipe): void };
  /** The Menu blacklist. Missing on a first visit. The row is there before its dishes are, so nothing moves under a tap. */
  noMore?: { dishes: NoMore[] | null } & Omit<ComponentProps<typeof NoMoreList>, "dishes">;
}) {
  const [open, setOpen] = useState(false);
  const [moreGoals, setMoreGoals] = useState(brief);
  const health = useHealth(patch);
  // Just taken over from Health, so it opens ready to change.
  const [taken, setTaken] = useState<"weight" | "activity" | null>(null);
  const own = (key: "weight" | "activity") => {
    setTaken(key);
    health.own(key);
  };
  const giveBack = (key: "weight" | "activity") => {
    setTaken(null);
    health.giveBack(key);
  };

  const other = state.otherGoal.trim();
  const goals = [...GOALS.filter((g) => state.goals.includes(g)).map((g) => ({ text: g as string, look: GOAL_LOOK[g] })), ...(other ? [{ text: other, look: OTHER }] : [])];
  const list = recipes && shownRecipes(recipes.history, recipes.wheel, state);
  const total = list ? list.made.length + list.others.length : 0;

  const activity = ACTIVITY.filter((a) => a === state.activity).map((a) => <Tag key={a} look={ACTIVITY_LOOK[a]}>{a}</Tag>);

  const toggleGoal = (g: (typeof GOALS)[number]) => patch({ goals: state.goals.includes(g) ? state.goals.filter((x) => x !== g) : GOALS.filter((x) => x === g || state.goals.includes(x)) });
  const toggleActivity = (a: (typeof ACTIVITY)[number]) => patch({ activity: state.activity === a ? "" : a });

  const goalsField = bare ? (
    <div role="group" aria-label="Goals" className="py-3.5">
      <button type="button" aria-expanded={moreGoals} aria-controls="more-goals" onClick={() => setMoreGoals((o) => !o)} className="-my-3 flex min-h-11 w-full items-center justify-between gap-4 text-left focus-visible:outline-2 focus-visible:outline-ink">
        <span className={name}>Goals</span>{" "}
        <span className="sr-only">Show more goals</span>
        <ChevronDown aria-hidden size={20} strokeWidth={1.75} className={clsx("shrink-0 text-secondary transition-transform duration-300 motion-reduce:transition-none", moreGoals && "rotate-180")} />
      </button>
      {goals.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {GOALS.filter((g) => state.goals.includes(g)).map((g) => <Chip key={g} look={GOAL_LOOK[g]} on aria-pressed onClick={() => toggleGoal(g)}>{g}</Chip>)}
          {/* Typed in below, so tapping it goes there rather than losing the words. */}
          {other && !moreGoals && <Chip look={OTHER} on onClick={() => setMoreGoals(true)}>{other}</Chip>}
        </div>
      ) : (
        !moreGoals && <span className="mt-1 block text-[15px] leading-6 text-secondary">None yet</span>
      )}
      <Fold id="more-goals" open={moreGoals}>
        <div className="flex flex-wrap gap-2 pt-2">
          {GOALS.filter((g) => !state.goals.includes(g)).map((g) => <Chip key={g} look={GOAL_LOOK[g]} on={false} aria-pressed={false} onClick={() => toggleGoal(g)}>{g}</Chip>)}
          <label className={clsx(chip, "cursor-text focus-within:outline-2 focus-within:outline-ink", other ? [OTHER.color, "font-medium"] : "bg-card text-secondary")}>
            <Pencil aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
            <input
              aria-label="Other goal"
              placeholder="Other"
              maxLength={80}
              value={state.otherGoal}
              onChange={(e) => patch({ otherGoal: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="max-w-[60vw] min-w-0 border-0 bg-transparent p-0 [field-sizing:content] placeholder:text-secondary focus:outline-none"
            />
          </label>
        </div>
      </Fold>
    </div>
  ) : (
    <PickRow
      id="goals-panel"
      label="Goals"
      chosen={goals.length ? <TagLine tags={goals} /> : <None>Not selected</None>}
    >
      <div role="group" aria-label="Goals" className="flex flex-col gap-3">
        {GOALS.map((g) => {
          const on = state.goals.includes(g);
          return (
            <Tile
              key={g}
              look={GOAL_LOOK[g]}
              on={on}
              label={g}
              aria-pressed={on}
              onClick={() => toggleGoal(g)}
            />
          );
        })}
        <label data-other-goal className={clsx(tile, "cursor-text focus-within:outline-2 focus-within:outline-ink", other ? OTHER.color : "bg-card")}>
          <Pencil aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
          <input
            aria-label="Other goal"
            placeholder="Other"
            maxLength={80}
            value={state.otherGoal}
            onChange={(e) => patch({ otherGoal: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className={clsx("h-14 min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] leading-6 placeholder:text-ink focus:outline-none", other && "font-medium")}
          />
          <Dot on={!!other} />
        </label>
      </div>
    </PickRow>
  );

  const activityField = bare ? (
    <div role="radiogroup" aria-label="Activity" className="py-3.5">
      <span className={name}>Activity</span>
      <div className="mt-2 flex flex-wrap gap-2">
        {ACTIVITY.map((a) => <Chip key={a} look={ACTIVITY_LOOK[a]} on={state.activity === a} role="radio" aria-checked={state.activity === a} onClick={() => toggleActivity(a)}>{a}</Chip>)}
      </div>
    </div>
  ) : (
    <PickRow
      id="activity-panel"
      label="Activity"
      chosen={activity.length ? activity : <None>Not selected</None>}
      startOpen={taken === "activity"}
    >
      <div role="radiogroup" aria-label="Activity" className="flex flex-col gap-3">
        {ACTIVITY.map((a) => (
          <Tile key={a} look={ACTIVITY_LOOK[a]} on={state.activity === a} label={a} about={ACTIVITY_MEANS[a]} aria-label={a} role="radio" aria-checked={state.activity === a} onClick={() => toggleActivity(a)} />
        ))}
      </div>
    </PickRow>
  );

  const fields = (
    <div className={clsx("divide-y divide-rule *:rounded-none!", !bare && "pb-2")}>
      {goalsField}

      {!brief && <HealthRow health={health} />}

      {!brief && <div>
        {health.synced("activity") && state.activity ? (
          <SyncedRow id="activity" label="Activity" onOwn={() => own("activity")}><span className="mt-2 block">{activity}</span></SyncedRow>
        ) : (
          activityField
        )}
        {health.owned("activity") && <UseHealth onClick={() => giveBack("activity")} />}
      </div>}

      {!brief && <div>
        {health.synced("weight") && state.weight ? (
          <SyncedRow id="weight" label="Weight" onOwn={() => own("weight")}><span className="tabular-nums">{state.weight}</span> <span className="text-secondary">lb</span></SyncedRow>
        ) : (
          <label className={clsx(field, "cursor-text")}>
            <span className="min-w-0 flex-1">
              <span className={name}>Weight</span>
              <span className="mt-1 flex items-baseline gap-1.5">
                <input
                  aria-label="Weight"
                  autoFocus={taken === "weight"}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={state.weight}
                  onChange={(e) => patch({ weight: e.target.value })}
                  placeholder="Add"
                  // As wide as the number, so "lb" sits right after it.
                  style={state.weight !== "" ? { width: `${state.weight.length + 0.5}ch` } : undefined}
                  className={clsx(value, "[appearance:textfield] tabular-nums [&::-webkit-inner-spin-button]:appearance-none")}
                />
                {state.weight !== "" && <span aria-hidden className="text-[15px] leading-6 text-secondary">lb</span>}
              </span>
            </span>
          </label>
        )}
        {health.owned("weight") && <UseHealth onClick={() => giveBack("weight")} />}
      </div>}
      {/* Ellie, Dec 28: these "feel like they should be text boxes, not text lines", on Edit profile and Plan next week. */}
      <div className={clsx("flex flex-col gap-4 pt-3.5", (!bare || noMore) && "pb-5")}>
        {FOOD.map(([label, key, hint]) => (
          <label key={key} className="block cursor-text">
            <span className={name}>{label}</span>
            <textarea aria-label={label} placeholder={hint} value={state[key]} onChange={(e) => patch({ [key]: e.target.value })} className="mt-2 block min-h-20 w-full resize-none rounded-btn border-0 bg-card px-4 py-3 text-[15px] leading-6 text-ink [field-sizing:content] placeholder:text-secondary focus:outline-2 focus:outline-ink" />
          </label>
        ))}
      </div>
      {noMore && <PickRow id="no-more-panel" label="Menu blacklist" count={noMore.dishes?.length}>
        {(times) => noMore.dishes && <NoMoreList key={times} {...noMore} dishes={noMore.dishes} />}
      </PickRow>}
      {recipes && list && <PickRow id="history-panel" label="Recipe history" count={total}>
        <History list={list} onEdit={recipes.onEdit} onOpen={recipes.onOpen} onDelete={(title) => patch(deleteRecipe(state, recipes.history, title))} onPutBack={() => patch(putBackRecipes(state, recipes.history))} />
      </PickRow>}
    </div>
  );

  if (bare) return <div data-about>{fields}</div>;
  return (
    <div data-about className="mt-4 rounded-2xl bg-white px-5">
      <div className="flex min-h-20 items-center gap-4">
        <ProfilePicture className="size-12" />
        <button
          type="button"
          aria-expanded={open}
          aria-controls="about-panel"
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-14 flex-1 items-center justify-between rounded-xl text-left text-[17px] leading-6 font-medium focus-visible:outline-2 focus-visible:outline-ink"
        >
          About me
          <ChevronDown aria-hidden size={20} strokeWidth={1.75} className={clsx("shrink-0 text-secondary transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} />
        </button>
      </div>
      <Fold id="about-panel" open={open}>
        {fields}
      </Fold>
    </div>
  );
}
