"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { clearFinishedTimer } from "@/lib/voice/cook-memory";
import type { CookedMeal, DeckActions, DeckData, DeckMeal, MealStatus, SwapOption, Verdict } from "@/lib/plan/types";
import { PERIOD_COLOR, PERIOD_LABEL, SKIP_REASONS, byEatingOrder, slotPosition } from "@/lib/plan/types";
import { CookedSheet, uploadToRecipe, type CookedActions } from "./cooked-sheet";
import { NoMoreSheet } from "./no-more-sheet";
import { SwapSheet } from "./swap-sheet";
import { ToastBar } from "../toast";
import { NoMeals, PlanReminder } from "./plan-next-week";
import { TopBar } from "./top-bar";
import { MealCard, type SwipeSide } from "./meal-card";
import { History, WeekTabs, weekday, type WeekTab } from "./week-tabs";
import { RecipeSheet } from "@/components/recipe-sheet";
import { returningTo, shrinkToCard } from "@/lib/motion/card-reveal";
import { ASK_MS, TOAST_MS } from "@/lib/toast";
import { useReducedMotion } from "./use-reduced-motion";
import { useToday } from "./use-today";
import { dayLabel } from "./format";

type Place = { date: string; position: number };
/** `gone`: it left the plan, and nothing should show it. */
type Change = { status: MealStatus; swap?: SwapOption; place?: Place; gone?: boolean };
/** `from`: the status the server had when the change was made. Once the server says something else, the change has landed. */
type Override = Change & { from?: MealStatus };
/** How to take the last action back: what each card showed before, and the call that reverses it on the server. */
type Undo = { before: [id: number, prev: Override | undefined][]; saved: Promise<boolean>; call(): Promise<void> };
/** `skips`: how many skipped meals this one Undo brings back. */
/** `left`: the meal that just left the plan, whose dish she might not want again. */
/** `why`: the reason she gave for skipping it, null until she does. Left out when it wasn't a skip. */
type Toast = { id: number; text: string; undo?: Undo; skips?: number; left?: DeckMeal; why?: string | null };


/** Puts each card back to what it showed before. */
const revert = (o: Record<number, Override>, before: Undo["before"]) => {
  const copy = { ...o };
  for (const [id, prev] of before) {
    if (prev) copy[id] = prev;
    else delete copy[id];
  }
  return copy;
};

/** "Monday, Dec 21" from an ISO date; "Today · Wednesday, Dec 16" when it's near. */
const dayHeader = (iso: string, today: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
  const near = dayLabel(iso, today);
  return ["Today", "Tomorrow", "Yesterday"].includes(near) ? `${near} · ${date}` : date;
};

const effective = (m: DeckMeal, o: Override | undefined): DeckMeal => {
  if (!o || o.from !== m.status) return m;
  const s = o.swap;
  return {
    ...m,
    status: o.status,
    ...o.place,
    ...(s
      ? {
          title: s.title,
          variant: s.variant ?? null,
          macros: s.macros,
          minutes: s.minutes,
          imageUrl: s.imageUrl,
          swapPhotoUrl: s.imageUrl,
          plate: null,
          crop: null,
          wheel: s.wheel ?? null,
          inRotation: !!s.wheel,
          leftoverOf: null,
          uses: undefined,
          lastNote: null,
          recipeNotes: null,
          ingredients: s.ingredients ?? [],
          makes: s.makes,
          steps: s.steps ?? [],
          swapOptions: m.swapOptions.filter((x) => x.key !== s.key),
        }
      : null),
  };
};

/**
 * The meal deck: this week's meals as a list in eating order, the next one first. State is optimistic: the card moves at once, `actions.*` runs behind it,
 * and a failure puts the card back and says so.
 *
 * `importHref` (optional) is where the empty state sends her to bring in next week.
 */
export function MealDeck({
  data,
  actions,
  cookedActions,
  initialCooked,
  importHref,
  cookHref = (id) => `/cook/${id}`,
}: {
  data: DeckData;
  actions: DeckActions;
  cookedActions: CookedActions;
  /** Opens the cooked sheet on load (`?cooked=<mealId>`). */
  initialCooked?: CookedMeal | null;
  importHref?: string;
  /** Where a card or the voice button goes. */
  cookHref?: (mealId: number) => string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [over, setOver] = useState<Record<number, Override>>({});
  const [toast, setToast] = useState<Toast | null>(null);
  const [swapFor, setSwapFor] = useState<DeckMeal | null>(null);
  const [openId, setOpenId] = useState<number | null>(returningTo);
  const [cooked, setCooked] = useState<CookedMeal | null>(initialCooked ?? null);
  const [cookedFrom, setCookedFrom] = useState<"rate" | "wheel">("rate");
  const [recipe, setRecipe] = useState<DeckMeal | null>(null);
  const [noMore, setNoMore] = useState<DeckMeal | null>(null);
  const [tab, setTab] = useState<WeekTab>("todo");
  const [swiped, setSwiped] = useState<{ id: number; side: SwipeSide } | null>(null);
  // Amounts being changed: shown at once, until the server's copy of them arrives.
  const [adding, setAdding] = useState(false);
  const seq = useRef(0);
  const refocus = useRef<number | null>(null);
  const raf = useRef(0);
  const reveal = useRef<number | null>(null);

  const today = useToday(data.today.date);

  const saved = useMemo(() => [...data.meals, ...(data.skipped ?? []), ...(data.made ?? [])], [data.meals, data.skipped, data.made]);
  const savedStatus = useMemo(() => new Map(saved.map((m) => [m.id, m.status])), [saved]);
  // A meal that has left the plan can come back later (Claude's alternates do), so what was done to it is forgotten.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setOver((o) => Object.fromEntries(Object.entries(o).filter(([id]) => savedStatus.has(Number(id)))));
  }
  /** What's been changed on a card and hasn't reached the server's copy yet. */
  const live = (id: number): Override | undefined => (over[id] && over[id].from === savedStatus.get(id) ? over[id] : undefined);

  // Feedback r5: skipped meals stay with the week; an override can move a card between the lists at once.
  const meals = useMemo(
    () =>
      saved
        .filter((m) => !(over[m.id]?.gone && over[m.id].from === m.status))
        .map((m) => effective(m, over[m.id]))
        .sort(byEatingOrder),
    [saved, over],
  );
  const queue = meals.filter((m) => m.status === "queued");
  // Skipped meals just swapped into another slot. Only cards still here count: once the page refreshes, a swapped
  // card has a new id and its old override says nothing.
  const reused = new Set(meals.map((m) => live(m.id)?.swap?.key));
  const past = meals.filter((m) => m.status === "done" || ((m.status === "skipped" || m.status === "swapped") && !reused.has(`week:${m.id}`))).reverse();
  const top = queue[0];
  /** The plan's last day, whatever has been made or skipped by then. */
  const lastDay = meals.at(-1)?.date;
  // Only by the phone's own date. The server's guess is a day ahead by evening in New York, and showing the button a day
  // early, then taking it back, would move every card under her finger.
  const phoneDay = useToday("");
  const ending = !!importHref && !!lastDay && phoneDay >= lastDay;

  // A swap that finishes saving while this sheet is open gives the card a new id, so find it by its place then.
  // Without that the sheet vanished and the pick was dropped.
  const swapping = swapFor && (queue.find((m) => m.id === swapFor.id) ?? queue.find((m) => m.date === swapFor.date && m.period === swapFor.period && m.position === swapFor.position) ?? null);

  // The toast clears itself.
  // Its clock starts once the sheets are out of the way, so it's seen for its full 8 s.
  const covered = cooked !== null || swapping !== null || recipe !== null || noMore !== null;
  useEffect(() => {
    if (!toast || covered) return;
    const t = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), toast.left ? ASK_MS : TOAST_MS);
    return () => clearTimeout(t);
  }, [toast, covered]);

  // Like Reminders: touching anywhere else puts a swiped card back.
  const swipedId = swiped?.id;
  useEffect(() => {
    if (swipedId === undefined) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.(`[data-meal-card="${swipedId}"]`)) setSwiped(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [swipedId]);

  const notify = useCallback((text: string, undo?: Undo, skips?: number, left?: DeckMeal) => {
    setToast({ id: ++seq.current, text, undo, skips, left, ...(skips && left ? { why: null } : null) });
  }, []);

  /** Ellie, Dec 31: why she skipped, in one tap if she feels like it, in the message that says it was. */
  const sayWhy = (m: DeckMeal, reason: string) => {
    const next = toast?.why === reason ? null : reason;
    const show = (why: string | null) => setToast((t) => (t?.left?.id === m.id ? { ...t, why } : t));
    const before = toast?.why ?? null;
    show(next);
    // The skip is sent first, so this finds it skipped.
    void toast?.undo?.saved.then((ok) => (ok ? actions.why?.(m.id, next) : undefined)).catch(() => show(before));
  };

  /** Show the change now, save it behind, and offer Undo; if saving fails, put it back and say so. */
  const run = (wanted: [id: number, next: Change][], text: string, call: () => Promise<void>, reverse: () => Promise<void>, { skipping = false, left }: { skipping?: boolean; left?: DeckMeal } = {}) => {
    const changes = wanted.map(([id, next]): [number, Override] => [id, { ...next, from: savedStatus.get(id) }]);
    const before: Undo["before"] = changes.map(([id]) => [id, live(id)]);
    setSwiped(null);
    setOver((o) => ({ ...o, ...Object.fromEntries(changes) }));
    const saved = call().then(
      () => true,
      () => {
        // Unless something newer has happened to the same cards since.
        setOver((o) => (changes.every(([id, next]) => o[id] === next) ? revert(o, before) : o));
        // Meals skipped just before it keep their Undo, which already leaves this one alone.
        setToast((t) => {
          const others = skipping && t?.skips ? t.skips - 1 : 0;
          return others ? { ...t!, id: ++seq.current, text: `Didn’t save. Skipped ${others} ${others === 1 ? "meal" : "meals"}`, skips: others, left: undefined } : { id: ++seq.current, text: "Couldn’t save that. The card is back." };
        });
        return false;
      },
    );
    // Meals skipped one after another, while the message is up, share its one Undo.
    const last = skipping && toast?.skips ? toast.undo : undefined;
    const skips = skipping ? (last ? toast!.skips! : 0) + 1 : undefined;
    if (!last) return notify(text, { before, saved, call: reverse }, skips, left);
    notify(
      `Skipped ${skips} meals`,
      {
        before: [...before, ...last.before],
        saved: Promise.all([saved, last.saved]).then((ok) => ok.some(Boolean)),
        call: async () => {
          const tried = await Promise.allSettled([saved.then((ok) => (ok ? reverse() : undefined)), last.saved.then((ok) => (ok ? last.call() : undefined))]);
          if (tried.some((t) => t.status === "rejected")) throw new Error("Not everything came back.");
        },
      },
      skips,
      left,
    );
  };

  /** Ellie, Dec 31: a dish she doesn't want planned again, and why. */
  const dontGive = (m: DeckMeal, reasons: string[], note: string) => {
    const { judge } = actions;
    if (!judge) return;
    let was: Verdict | null = null;
    const saved = judge(m.id, { verdict: "no", reasons, note }).then(
      (before) => {
        was = before;
        return true;
      },
      () => {
        setToast({ id: ++seq.current, text: "Couldn’t save that. Try again.", left: m });
        return false;
      },
    );
    notify("Claude won’t plan it again", { before: [], saved, call: async () => void (await judge(m.id, was)) });
  };

  const undo = () => {
    const u = toast?.undo;
    if (!u) return;
    setToast(null);
    setCooked((c) => (u.before.some(([id]) => id === c?.mealId) ? null : c));
    setOver((o) => revert(o, u.before));
    // Nothing to reverse if it never saved (reversing a trade that didn't happen would make it happen).
    void u.saved.then((ok) => (ok ? u.call() : undefined)).catch(() => notify("Couldn’t undo that. Try again in a moment."));
  };

  const placeOf = (m: DeckMeal): Place => ({ date: m.date, position: m.position });

  const swapWith = (meal: DeckMeal, o: SwapOption) => {
    const [kind, ref] = o.key.split(":");
    const other = kind === "trade" ? queue.find((m) => m.id === Number(ref)) : undefined;
    const trade = () => actions.swap(meal.id, o.key);
    if (other) {
      // Feedback r5: two meals still to come trade days. Trading again is the undo.
      run(
        [
          [meal.id, { ...live(meal.id), status: "queued", place: placeOf(other) }],
          [other.id, { ...live(other.id), status: "queued", place: placeOf(meal) }],
        ],
        `Swapped with ${dayLabel(other.date, today)}`,
        trade,
        trade,
      );
    } else {
      run([[meal.id, { ...live(meal.id), status: "queued", swap: o }]], "Swapped", () => actions.swap(meal.id, o.key), () => actions.undo(meal.id), { left: meal });
    }
  };

  // Back from cooking: the cooking screen's colour shrinks onto the card it came from.
  useLayoutEffect(() => shrinkToCard((id) => document.querySelector<HTMLElement>(`[data-meal-card="${id}"]`)), []);

  /** To the plan, with the meal that just came back open and on screen. */
  const showInPlan = (id: number) => {
    refocus.current = -1;
    setTab("todo");
    setOpenId(id);
    reveal.current = id;
  };
  // Once the plan is showing again, bring that meal to the middle. A meal made again arrives with the page's next data.
  useEffect(() => {
    if (reveal.current === null || tab !== "todo") return;
    const el = document.querySelector(`[data-meal-toggle="${reveal.current}"]`)?.closest("article");
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: reduced ? "instant" : "smooth" });
    reveal.current = null;
  }, [tab, reduced, saved]);

  /** Feedback r8: a skipped or swapped-out meal goes back in the plan, today or on its own day. */
  const restore = (m: DeckMeal, date: string) => {
    const from = placeOf(m);
    const position = slotPosition(queue.filter((q) => q.date === date), m.period, m.position);
    run(
      [[m.id, { status: "queued", place: { date, position } }]],
      date === today ? "Moved to today" : `Back on ${weekday(date)}`,
      () => actions.restore(m.id, date),
      () => actions.putBack(m.id, { ...from, why: m.note }),
    );
    showInPlan(m.id);
  };

  /** Ellie, Dec 26: "you should be able to like remake them". Its id comes from the server, so the card shows once that's back. */
  const again = async (m: DeckMeal) => {
    const { again: add, unagain } = actions;
    if (adding || !add || !unagain) return;
    setAdding(true);
    try {
      const id = await add(m.id, today);
      notify("Added to today", { before: [], saved: Promise.resolve(true), call: () => unagain(id) });
      showInPlan(id);
    } catch {
      notify("Couldn’t add that. Try again.");
    } finally {
      setAdding(false);
    }
  };

  /** Figg guessed wrong: this variant is a recipe of its own. */
  const split = async (m: DeckMeal) => {
    const { split: go, unsplit } = actions;
    if (adding || !go || !unsplit) return;
    setAdding(true);
    try {
      const id = await go(m.id);
      notify("Now its own recipe", { before: [], saved: Promise.resolve(true), call: () => unsplit(id) });
    } catch {
      notify("Couldn’t save that. Try again.");
    } finally {
      setAdding(false);
    }
  };

  const standIn = (m: DeckMeal) => (m.status === "swapped" ? queue.find((q) => q.id === m.swappedTo) : undefined);

  /** A swapped-out meal takes its place back from the one that replaced it. */
  const unswap = (m: DeckMeal) => {
    const other = standIn(m);
    if (!other) return;
    // How the swap was made, to make it again: a copy of another meal, a Rotation recipe, or one of Claude's alternates.
    const copy = other.planKey.match(/~(rot|week)(\d+)$/);
    run(
      [
        [m.id, { status: "queued", place: placeOf(other) }],
        [other.id, { status: "swapped", gone: true }],
      ],
      "Swap undone",
      () => actions.undo(m.id),
      () => actions.swap(m.id, copy ? `${copy[1]}:${copy[2]}` : `alt:${other.id}`),
    );
    showInPlan(m.id);
  };

  /** Opening one card closes another: hold the tapped card still on screen while the other folds. */
  const toggle = (id: number, el: HTMLElement) => {
    setSwiped(null);
    const top0 = el.getBoundingClientRect().top;
    // Only a card that closes ABOVE the tapped one can shift it.
    const prev = openId !== null && openId !== id ? document.querySelector<HTMLElement>(`[data-meal-toggle="${openId}"]`)?.closest("article") : null;
    const above = prev && prev.getBoundingClientRect().top < top0 ? prev : null;
    const h0 = above?.offsetHeight ?? 0;
    setOpenId((o) => (o === id ? null : id));
    cancelAnimationFrame(raf.current);
    if (!above) return;
    let t0 = 0;
    const hold = (now: number) => {
      t0 ||= now;
      if (el.isConnected && above.isConnected && above.offsetHeight !== h0) {
        const d = el.getBoundingClientRect().top - top0;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const to = Math.min(max, Math.max(0, window.scrollY + d));
        if (Math.abs(d) > 0.5 && to !== window.scrollY) window.scrollTo({ top: to, behavior: "instant" });
      }
      if (now - t0 < 320) raf.current = requestAnimationFrame(hold);
    };
    raf.current = requestAnimationFrame(hold);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const closeCooked = () => {
    setCooked(null);
    if (initialCooked) router.replace(pathname);
  };

  const openCooked = (m: DeckMeal, from: "rate" | "wheel" = "rate") => {
    setCookedFrom(from);
    setCooked({
      mealId: m.id,
      recipeId: m.recipeId,
      title: m.title,
      rating: m.rating ?? null,
      note: m.note ?? null,
      inRotation: !!m.inRotation,
      period: m.period,
      photoUrl: null,
      // Ellie, Dec 30: "Old photo should show up if it's a repeat recipe". An older plan's copy of the dish can have it.
      imageUrl: m.imageUrl ?? m.swapPhotoUrl,
      plate: m.plate,
      crop: m.imageUrl ? m.crop : null,
    });
  };

  // Feedback r5: "swap for any lunch in this week's meal plan": every other one, then what the server offers.
  const swapMeal = swapping && {
    ...swapping,
    swapOptions: [
      ...queue
        // Any other day this week, gone by or not: a lunch she missed can still be had. Two on the same day would trade nothing.
        .filter((m) => m.period === swapping.period && m.date !== swapping.date)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m): SwapOption => ({ key: `trade:${m.id}`, source: "week", title: m.title, variant: m.variant, macros: m.macros, minutes: m.minutes, imageUrl: m.swapPhotoUrl ?? m.imageUrl, when: dayLabel(m.date, today) })),
      ...swapping.swapOptions,
    ],
  };

  // The pick lands once the sheet has slid away, so it reads the card as it is then.
  const swapNow = useRef<DeckMeal | null>(null);
  useEffect(() => {
    swapNow.current = swapping;
  });

  // After Made it / Skip removes a card, focus would fall to <body>: send it to the toast's Undo, else the next card.
  useEffect(() => {
    if (refocus.current === null || cooked || swapping || noMore) return;
    const target =
      document.querySelector<HTMLElement>("[data-toast-undo]") ??
      document.querySelector<HTMLElement>(`[data-meal-toggle="${refocus.current}"]`);
    if (target) {
      target.focus({ preventScroll: true });
      refocus.current = null;
    }
  }, [cooked, swapping, noMore, toast, queue.length]);

  const sheets = (
    <>
      {cooked && <CookedSheet key={cooked.mealId} meal={cooked} start={cookedFrom} actions={{
            ...cookedActions,
            async uploadPhoto(...upload) {
              const url = await (cookedActions.uploadPhoto ?? uploadToRecipe)(...upload);
              // An upload isn't a server action, so the page has to be told, or the old photo is back next time.
              router.refresh();
              return url;
            },
          }} onClose={closeCooked} />}
      {recipe && <RecipeSheet key={recipe.id} recipe={{ id: recipe.recipeId, title: recipe.title, imageUrl: recipe.imageUrl, plate: recipe.plate, ...(recipe.crop && { photoFocusX: recipe.crop.x, photoFocusY: recipe.crop.y, photoZoom: recipe.crop.zoom }) }} photo={() => document.querySelector<HTMLElement>(`[data-row-photo="${recipe.id}"]`)} color={PERIOD_COLOR[recipe.period]} onClose={() => setRecipe(null)} />}
      {noMore && (
        <NoMoreSheet
          title={noMore.title}
          onDone={(reasons, note) => dontGive(noMore, reasons, note)}
          onClose={() => {
            // Back to the message it was opened from.
            refocus.current = -1;
            setNoMore(null);
          }}
        />
      )}
      <ToastBar toast={covered || !toast ? null : { ...toast, ask: toast.left && actions.judge ? { label: "Don’t give me this again", onPress: () => setNoMore(toast.left!) } : undefined, why: toast.left && toast.why !== undefined && actions.why ? { options: SKIP_REASONS, picked: toast.why, onPick: (r) => sayWhy(toast.left!, r) } : undefined }} onUndo={undo} />
    </>
  );

  const skipped = past.filter((m) => m.status === "skipped").length;
  const anySkipped = past.some((m) => m.status !== "done");
  const choose = (t: WeekTab) => {
    setSwiped(null);
    reveal.current = null;
    setTab(t);
  };
  const list = (
    <History
      meals={past}
      earlier={data.earlier ?? []}
      today={today}
      busy={adding}
      canUndoSwap={(m) => !!standIn(m)}
      onOpen={setRecipe}
      onRate={(m) => openCooked(m)}
      onWheel={(m) => openCooked(m, "wheel")}
      // One skipped this week moves; anything made, or from another week, stays in History and is copied.
      onAgain={(m) => (m.status !== "done" && savedStatus.has(m.id) ? restore(m, today) : void again(m))}
      onUndo={(m) => (m.status === "swapped" ? unswap(m) : restore(m, m.date))}
    />
  );

  // Empty
  if (!top && !swapMeal) {
    return (
      <div className="mx-auto max-w-md">
        {/* Feedback r1: tab and title renamed "Meal plan" -> "Plan"; the daily totals strip is gone (irrelevant without Health sync). */}
        <TopBar title="Plan" action="import" reminding={!!importHref} />
        {importHref && <PlanReminder when="done" />}
        <WeekTabs
          tab={tab}
          onTab={choose}
          skipped={skipped}
          plan={
            <NoMeals title="All caught up">{anySkipped ? "Nothing left to cook but what you skipped." : "Every meal for this week is handled."}</NoMeals>
          }
        >
          {list}
        </WeekTabs>
        {sheets}
      </div>
    );
  }

  return (
    <div className="relative mx-auto max-w-md">
      <TopBar title="Plan" action="import" reminding={ending} />
      {ending && <PlanReminder when={phoneDay > lastDay ? "over" : "ending"} />}

      <WeekTabs
        tab={tab}
        onTab={choose}
        skipped={skipped}
        plan={
          <div className="mt-6 flex flex-col gap-3">
            {queue.map((m, i) => (
              <Fragment key={m.id}>
                {(i === 0 || queue[i - 1].date !== m.date) && (
                  <h2 className={`${i === 0 ? "" : "mt-4 "}px-1 text-[13px] leading-5 font-medium text-secondary`}>
                    {dayHeader(m.date, today)}
                  </h2>
                )}
                <MealCard
                  meal={m}
                  open={openId === m.id}
                  reduced={reduced}
                  cookHref={cookHref(m.id)}
                  swiped={swiped?.id === m.id ? swiped.side : null}
                  onSwiped={(side) => setSwiped(side && { id: m.id, side })}
                  onToggle={(el) => toggle(m.id, el)}
                  onDone={() => {
                    refocus.current = queue[i + 1]?.id ?? queue[i - 1]?.id ?? -1;
                    clearFinishedTimer(m.id);
                    run([[m.id, { ...live(m.id), status: "done" }]], `Marked ${PERIOD_LABEL[m.period].toLowerCase()} done`, () => actions.done(m.id), () => actions.undo(m.id));
                    openCooked(m);
                  }}
                  onSkip={() => {
                    refocus.current = queue[i + 1]?.id ?? queue[i - 1]?.id ?? -1;
                    run([[m.id, { ...live(m.id), status: "skipped" }]], "Skipped", () => actions.skip(m.id), () => actions.undo(m.id), { skipping: true, left: m });
                  }}
                  onSwap={() => setSwapFor(m)}
                  onSplit={actions.split && (() => void split(m))}
                />
              </Fragment>
            ))}
          </div>
        }
      >
        {list}
      </WeekTabs>

      {swapMeal && (
        <SwapSheet
          meal={swapMeal}
          onClose={() => setSwapFor(null)}
          onPick={(o) => swapWith(swapNow.current ?? swapMeal, o)}
        />
      )}

      {sheets}
    </div>
  );
}
