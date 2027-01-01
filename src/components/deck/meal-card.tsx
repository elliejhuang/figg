"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { VoiceLink } from "../voice/voice-link";
import { Notes } from "../last-note";
import { DetailTabs, type DetailTab } from "../detail-tabs";
import { FigPhoto } from "../fig";
import { FoodIcon } from "../food-icons";
import { GLAZE, Plate } from "../plate";
import { RecipeImage } from "../recipe-image";
import { PERIOD_COLOR, PERIOD_LABEL, type DeckMeal } from "@/lib/plan/types";
import { EASE } from "@/lib/motion/curves";
import { growFromCard } from "@/lib/motion/card-reveal";
import { plateFor } from "@/lib/plates";
import { forServings } from "@/lib/portion";
import { macroRow, splitIngredient } from "./format";

// Feedback r1: one glide curve and length for every open/close, matching the swipe snap.
const GLIDE = "duration-[320ms] ease-[cubic-bezier(0.23,1,0.32,1)]";
// Ellie, Dec 29: the plate beside the title. The ingredients line up under the title, so their amounts are as wide as the plate.
const PLATE = "size-19 max-[359px]:size-14";
const AMOUNTS = "w-19 max-[359px]:w-14";
const PREVIEW_LINES = 3; // Feedback r1: a closed card shows this many ingredient lines, fading out.
const FADE = 40; // px of the fade at the bottom of the preview

/*
 * Feedback r5: the swipe copies Apple's Reminders (reference she approved): the actions grow in beside the card, the
 * outer one first, and stay after you let go until one is tapped; a full swipe does the outer one. Her change: they
 * are as tall as the card, with the card's own corners, instead of small pills.
 * Feedback r9: skipping was too easy and Swap was hard to reach. Past the two actions the card drags at half speed, so
 * a full swipe has to be meant.
 * Feedback r10: "if you pull it all the way through to skip, but if you pull it halfway through and click, then you
 * swap". Skip is the outer one; Swap sits beside the card and always takes a tap.
 */
const TILE = 88; // px, one action at rest
const GAP = 8; // px between the card and the actions
const REST = { left: 2 * (TILE + GAP), right: TILE + GAP };
const fullLeft = (w: number) => w * 0.66; // past here a release is Skip
const DRAG_PAST_REST = 0.5; // how much of the finger's travel the card follows once both left actions are out
const fullRight = (w: number) => w * 0.6; // past here a release is Made it
const DRAG_START = 10; // px of clear horizontal travel before a swipe is captured
const SNAP = "260ms cubic-bezier(0.23,1,0.32,1)";
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Where the card sits for a finger that has pulled it `to` px: one to one, then heavier past the left actions. */
const resist = (to: number) => (to < -REST.left ? -REST.left + (to + REST.left) * DRAG_PAST_REST : to);

export type SwipeSide = "left" | "right";

type Props = {
  meal: DeckMeal;
  open: boolean;
  reduced: boolean;
  cookHref: string;
  /** Which way this card is resting open, if it is. The deck owns it so only one card is open at a time. */
  swiped: SwipeSide | null;
  onSwiped(side: SwipeSide | null): void;
  onToggle(trigger: HTMLElement): void;
  onDone(): void;
  onSkip(): void;
  onSwap(): void;
  /** Makes a variant its own recipe. */
  onSplit?(): void;
};

/** Height animates 0 → auto via grid rows. Closed content is inert (out of tab order and the a11y tree) and invisible once the fold ends. */
function Collapse({ open, reduced, children }: { open: boolean; reduced: boolean; children: React.ReactNode }) {
  return (
    <div
      className={clsx(
        "grid",
        open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
        !reduced && `transition-[grid-template-rows,visibility] ${GLIDE}`,
      )}
    >
      <div className="min-h-0 overflow-hidden" inert={!open}>
        {children}
      </div>
    </div>
  );
}

type Row = { amount: string; name: string; note: string | null };

/**
 * Feedback r1: closed, the ingredient list is clipped to its first few lines and fades out (a hint that a tap opens it);
 * open, it grows to its full height. The height is measured and animated, so the card glides instead of popping.
 * Feedback r5: open, it shows either tab, and glides between their heights too.
 */
function Details({ items, steps, notes, tab, open, reduced, panelId, tabId }: { items: Row[]; steps: string[]; notes: React.ReactNode; tab: DetailTab; open: boolean; reduced: boolean; panelId: string; tabId: string }) {
  const inner = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<{ preview: number; full: number } | null>(null);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => {
      const lis = el.querySelectorAll("ul > li");
      const last = lis[Math.min(PREVIEW_LINES, lis.length) - 1];
      const full = el.offsetHeight;
      setH((c) => {
        // The preview is always ingredients; keep its height while Steps is showing.
        const preview = last ? last.getBoundingClientRect().bottom - el.getBoundingClientRect().top + 4 : (c?.preview ?? 0);
        return c && c.preview === preview && c.full === full ? c : { preview, full };
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items, tab]);

  const fade = items.length > PREVIEW_LINES && !!h;
  const px = h ? (open ? h.full : h.preview) : undefined;
  const glide = "320ms cubic-bezier(0.23,1,0.32,1)";
  const t = reduced ? "none" : `height ${glide}, mask-position ${glide}, -webkit-mask-position ${glide}`;
  // The mask is a tall image whose last FADE px go from opaque to clear. Closed, it sits so that fade is at the bottom edge; opening slides the fade out of view.
  const image = `linear-gradient(to bottom, #000 calc(100% - ${FADE}px), transparent)`;
  const size = `100% calc(100% + ${FADE}px)`;
  const at = `0 ${open ? 0 : -FADE}px`;
  const mask = fade
    ? { maskImage: image, WebkitMaskImage: image, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskSize: size, WebkitMaskSize: size, maskPosition: at, WebkitMaskPosition: at }
    : {};
  return (
    <div
      {...(open ? { role: "tabpanel", id: panelId, "aria-labelledby": tabId } : {})}
      className="overflow-hidden px-5"
      style={{ height: px, maxHeight: h ? undefined : PREVIEW_LINES * 28, transition: t, ...mask }}
    >
      {/* Feedback r1b: no hairline above the ingredients; a 12px gap keeps them a separate block. */}
      <div ref={inner} className="pt-3 pb-2">
        {tab === "ingredients" ? (
          items.length ? (
            <ul>
              {items.map((row, n) => (
                <li key={n} className="flex gap-3 py-1 text-[15px] leading-5">
                  <span className={clsx(AMOUNTS, "shrink-0 text-fig tabular-nums")}>{row.amount}</span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {row.name}
                    {row.note && <span className="ml-1.5 text-[13px] text-fig">{row.note}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            open && <p className="py-1 text-[15px] leading-5 text-fig">No ingredients listed</p>
          )
        ) : steps.length ? (
          <ol>
            {steps.map((step, n) => (
              <li key={n} className="flex gap-3 py-1.5 text-[15px] leading-[22px]">
                <span aria-hidden className="w-4 shrink-0 text-fig tabular-nums">{n + 1}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{step}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="py-1 text-[15px] leading-5 text-fig">No steps listed</p>
        )}
        {tab === "steps" && notes}
      </div>
    </div>
  );
}

/** What the card is of: the photo and plate it has on the wheel, or the meal's icon on a plain plate when it isn't there. */
function MealPlate({ meal: { period, wheel } }: { meal: DeckMeal }) {
  return (
    <span data-meal-plate={wheel ? "wheel" : "new"} className={clsx(PLATE, "relative flex shrink-0 items-center justify-center rounded-full")} style={{ backgroundColor: GLAZE }}>
      {wheel ? (
        <Plate name={plateFor(wheel)}>{wheel.photoUrl ? <RecipeImage src={wheel.photoUrl} sizes="76px" draggable={false} crop={wheel.crop ?? undefined} /> : <FigPhoto />}</Plate>
      ) : (
        <FoodIcon name={period} size={36} />
      )}
    </span>
  );
}

/** "spinach, rice and feta" */
const listed = (foods: string[]) => (foods.length > 1 ? `${foods.slice(0, -1).join(", ")} and ${foods.at(-1)}` : foods[0]);

const ACTIONS = {
  done: { label: "Made it", cls: "bg-fig text-white" },
  swap: { label: "Swap", cls: "bg-sage text-ink" },
  skip: { label: "Skip", cls: "bg-[#d1d1d6] text-ink" },
} as const;
type ActionKey = keyof typeof ACTIONS;

/** Where each action sits when the card is `x` px off its place (`w` wide). `armed`: a release would do the outer one. */
function tiles(x: number, w: number, armed: boolean): { key: ActionKey; size: number; offset: number; opacity: number }[] {
  const d = Math.abs(x);
  const room = Math.max(0, d - GAP);
  if (x > 0) return [{ key: "done", size: Math.min(room, w), offset: 0, opacity: clamp(room / TILE, 0, 1) }];
  if (armed) return [{ key: "skip", size: Math.min(room, w), offset: 0, opacity: 1 }, { key: "swap", size: 0, offset: Math.min(room, w), opacity: 0 }];
  // The outer one grows first, then the inner one between it and the card; further out, the outer stretches and the inner fades.
  const over = Math.max(0, d - REST.left);
  const outer = Math.min(room, TILE) + over;
  const inner = clamp(room - outer - GAP, 0, TILE);
  return [
    { key: "skip", size: outer, offset: 0, opacity: clamp(outer / TILE, 0, 1) },
    { key: "swap", size: inner, offset: outer + GAP, opacity: clamp(inner / TILE, 0, 1) * (1 - clamp(over / (fullLeft(w) - REST.left), 0, 1)) },
  ];
}

/** One meal as a solid coloured card. Tap to open it; swipe left for Swap and Skip, right for Made it. */
export function MealCard({ meal, open, reduced, cookHref, swiped, onSwiped, onToggle, onDone, onSkip, onSwap, onSplit }: Props) {
  const [drag, setDrag] = useState<number | null>(null); // the card's offset while a finger is on it
  const [exit, setExit] = useState<"done" | "skip" | null>(null);
  const [folding, setFolding] = useState<number | null>(null); // the height it folds from once it has left
  const [live, setLive] = useState(false); // the actions are on screen (kept while the card glides back)
  const [w, setW] = useState(358);
  const [tabWanted, setTab] = useState<DetailTab>("ingredients");
  const g = useRef<{ id: number; sx: number; sy: number; base: number; on: boolean; last: { x: number; t: number }; v: number } | null>(null);
  const moved = useRef(false);
  const box = useRef<HTMLElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const uid = useId();
  useEffect(() => () => clearTimeout(timer.current), []);

  // A swap changes the meal, not the card: the new one settles into the same place once the list has slid away.
  const now = `${meal.title}|${meal.variant ?? ""}`;
  const shownTitle = useRef(now);
  useLayoutEffect(() => {
    if (shownTitle.current === now) return;
    shownTitle.current = now;
    const move = reduced ? null : { transform: ["translateY(6px)", "none"] };
    for (const el of face.current?.children ?? []) if (!el.querySelector('[role="tablist"]')) el.animate({ opacity: [0, 1], ...move }, { duration: 260, easing: EASE });
  }, [now, reduced]);

  const router = useRouter();
  const leaving = useRef(false); // one tap, one trip to the cooking screen
  const rest = swiped === "left" ? -REST.left : swiped === "right" ? REST.right : 0;
  const x = exit ? (reduced ? 0 : (exit === "done" ? 1 : -1) * (w + GAP * 2)) : (drag ?? rest);
  const armed = exit !== null || (drag !== null && (drag <= -fullLeft(w) || drag >= fullRight(w)));

  // Once the card is home again the actions leave the page.
  useEffect(() => {
    if (!live || x !== 0) return;
    const t = setTimeout(() => setLive(false), 280);
    return () => clearTimeout(t);
  }, [live, x]);

  const fling = (kind: "done" | "skip") => {
    if (exit) return;
    const el = box.current;
    if (el) setW(el.offsetWidth);
    setLive(true);
    setDrag(null);
    setExit(kind);
    timer.current = setTimeout(() => {
      if (kind === "done" || reduced || !el) return kind === "done" ? onDone() : onSkip();
      // Skip: the gap it leaves folds shut, instead of the list jumping up.
      setFolding(el.offsetHeight);
      requestAnimationFrame(() => requestAnimationFrame(() => setFolding(0)));
      timer.current = setTimeout(onSkip, 240);
    }, reduced ? 150 : 220);
  };

  const down = (e: React.PointerEvent) => {
    moved.current = false;
    if (exit || (e.pointerType === "mouse" && e.button !== 0)) return;
    g.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, base: rest, on: false, last: { x: e.clientX, t: e.timeStamp }, v: 0 };
  };
  const at = (s: { sx: number; base: number }, clientX: number) => {
    const to = s.base + clientX - s.sx;
    // From a side that is already open, a swipe back stops at home rather than opening the other side.
    return resist(s.base < 0 ? Math.min(0, to) : s.base > 0 ? Math.max(0, to) : to);
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.sx;
    const dy = e.clientY - s.sy;
    if (!s.on) {
      if (Math.abs(dy) > DRAG_START && Math.abs(dy) > Math.abs(dx)) {
        g.current = null; // a vertical scroll: leave it alone
        return;
      }
      if (Math.abs(dx) < DRAG_START || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      s.on = true;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setW(box.current?.offsetWidth ?? w);
      setLive(true);
    }
    const dt = e.timeStamp - s.last.t;
    if (dt > 0) s.v = (e.clientX - s.last.x) / dt;
    s.last = { x: e.clientX, t: e.timeStamp };
    setDrag(at(s, e.clientX));
  };
  const up = (e: React.PointerEvent) => {
    const s = g.current;
    g.current = null;
    if (!s || s.id !== e.pointerId || !s.on) return;
    const to = at(s, e.clientX);
    if (to <= -fullLeft(w)) return fling("skip");
    if (to >= fullRight(w)) return fling("done");
    // Half an action out, or a flick that way, opens it; a flick back closes it.
    const flick = Math.abs(s.v) > 0.4 && e.timeStamp - s.last.t < 60 ? Math.sign(s.v) : 0;
    const side: SwipeSide | null =
      to < 0 && flick <= 0 && (flick < 0 || to < -(s.base < 0 ? REST.left / 2 : TILE / 2)) ? "left"
      : to > 0 && flick >= 0 && (flick > 0 || to > TILE / 2) ? "right"
      : null;
    setDrag(null);
    onSwiped(side);
  };
  const cancel = () => {
    g.current = null;
    setDrag(null);
  };

  const macros = macroRow(meal.macros);
  const makes = meal.makes ?? 1;
  const rows = useMemo(() => meal.ingredients.map((i) => splitIngredient(i.amount, i.name)), [meal.ingredients]);
  const tab = open ? tabWanted : "ingredients";
  // Cooking opens on the half she was reading.
  const cookPage = `${cookHref}?page=${tab}`;
  const grow = async () => {
    if (face.current) await growFromCard(meal.id, face.current);
  };
  const toggle = () => onToggle(box.current?.querySelector<HTMLElement>("[data-meal-toggle]") ?? box.current!);
  /** A closed card opens. Ellie, Dec 30: a card that's already open goes to the cooking screen. */
  const tap = () => {
    if (moved.current) moved.current = false;
    else if (swiped) onSwiped(null);
    else if (open) {
      if (leaving.current) return;
      leaving.current = true;
      void grow().then(() => {
        router.push(cookPage);
        // Still here long after: the page didn't come, so a tap may try again.
        setTimeout(() => (leaving.current = false), 4000);
      });
    } else {
      // Closed, the switch says Ingredients, so that's what a tap on the card opens to.
      setTab("ingredients");
      toggle();
    }
  };
  /** The way back to a small card, now that a tap on it goes to cooking. */
  const fold = () => {
    if (moved.current) moved.current = false;
    else if (swiped) onSwiped(null);
    else {
      toggle();
      const el = box.current!;
      el.querySelector<HTMLElement>("[data-meal-toggle]")?.focus({ preventScroll: true });
      // Closed from the bottom of a long card, its name can be off the top of the screen.
      if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
    }
  };
  /** Feedback r10: the switch is on closed cards too; choosing a half opens the card to it. */
  const choose = (t: DetailTab) => {
    if (!open || swiped || moved.current) tap();
    if (!swiped) setTab(t);
  };
  const run: Record<ActionKey, () => void> = {
    done: () => fling("done"),
    skip: () => fling("skip"),
    swap: () => {
      onSwiped(null);
      onSwap();
    },
  };
  const dragging = drag !== null;

  return (
    // Feedback r1: the <article> stays a direct child of the list (it holds the revealed actions); an inner layer slides.
    <article
      ref={box}
      data-meal-card={meal.id}
      aria-label={`${PERIOD_LABEL[meal.period]}: ${meal.title}${meal.variant ? `, ${meal.variant}` : ""}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      className="relative scroll-mt-[calc(16px+env(safe-area-inset-top))] rounded-[24px] text-ink select-none"
      style={{
        touchAction: "pan-y",
        ...(folding !== null ? { height: folding, marginBottom: folding ? 0 : -12, overflow: "hidden", transition: "height 220ms cubic-bezier(0.23,1,0.32,1), margin-bottom 220ms cubic-bezier(0.23,1,0.32,1)" } : null),
      }}
    >
      {live && folding === null &&
        tiles(x, w, armed).map((t) => (
          <button
            key={t.key}
            type="button"
            data-swipe-action={t.key}
            tabIndex={swiped ? 0 : -1}
            onClick={() => {
              if (moved.current) moved.current = false;
              else run[t.key]();
            }}
            className={clsx(
              "absolute inset-y-0 flex justify-center overflow-hidden rounded-[24px] text-[15px] font-medium whitespace-nowrap focus-visible:outline-ink",
              // An open card can be taller than the screen: keep the word up by the title.
              open ? "items-start pt-14" : "items-center",
              ACTIONS[t.key].cls,
            )}
            style={{
              width: t.size,
              [t.key === "done" ? "left" : "right"]: t.offset,
              opacity: t.opacity,
              pointerEvents: t.opacity < 0.5 ? "none" : undefined,
              transition: reduced ? "none" : dragging ? (Math.abs(x) > REST.left ? "width 120ms ease-out, opacity 120ms ease-out" : "none") : `width ${SNAP}, opacity ${SNAP}, right ${SNAP}, left ${SNAP}`,
            }}
          >
            {ACTIONS[t.key].label}
          </button>
        ))}
      <div
        ref={face}
        className="relative overflow-hidden rounded-[24px]"
        style={{
          backgroundColor: PERIOD_COLOR[meal.period],
          transform: `translate3d(${x}px,0,0)`,
          opacity: exit ? 0 : 1,
          transition: dragging || reduced ? "none" : `transform ${SNAP}, opacity 220ms ease-out`,
        }}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-describedby={open ? `${uid}-tap` : undefined}
          data-meal-toggle={meal.id}
          onClick={tap}
          className="block w-full cursor-pointer rounded-none p-5 pb-3 text-left hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
        >
          {/* Ellie, Dec 29: "tell which recipes are from my wheel already ... without messing up the symmetry of the cards", then
              "left of the title and ... got rid of the meal & time labels". Every card has the same plate in the same place:
              its photo on its own plate when it's on the wheel, its meal's icon on a plain one when it's new. */}
          <span className="flex gap-3">
            <MealPlate meal={meal} />
            <span className="flex min-w-0 flex-1 flex-col justify-center">
              <span className="sr-only">{`${PERIOD_LABEL[meal.period]}${meal.wheel ? ", on your wheel" : ""}: `}</span>
              <span data-meal-title className={clsx("text-[24px] leading-8 font-semibold tracking-[-0.02em] [overflow-wrap:anywhere]", open ? "block" : "line-clamp-4")}>
                {meal.title}
              </span>
              {/* Ellie, Dec 30: her own recipe, and what's different that day under its name. */}
              {meal.variant && <span data-meal-variant className="mt-1 block text-[15px] leading-5 font-medium text-ink [overflow-wrap:anywhere]">{meal.variant}</span>}
              {/* Ellie, Dec 31: leftovers go first, and the card says which one it uses. */}
              {!!meal.uses?.length && <span data-meal-uses className="mt-1 line-clamp-2 text-[13px] leading-5 text-fig [overflow-wrap:anywhere]">Uses your {listed(meal.uses)}</span>}
              {meal.leftoverOf && <span className="mt-1 block text-[13px] leading-5 text-fig">Leftover of {meal.leftoverOf}</span>}
            </span>
          </span>
          {/* Ellie, Dec 26: "macros can be a little bit more prominent. Right now, that's a little hard to see". Still plain
              numbers, no rings (feedback r1): each one bold over its name, in the card's own dark ink. */}
          <span data-meal-macros className="mt-3 grid grid-cols-4 gap-2 tabular-nums">
            {macros.map(({ label, value }, i) => (
              <span key={label} className="block min-w-0">
                <span className="block text-[17px] leading-6 font-semibold whitespace-nowrap text-ink">{value}</span>{" "}
                <span className="block text-[13px] leading-[18px] text-fig">{i === 0 ? "kcal" : label.toLowerCase()}</span>
              </span>
            ))}
          </span>
        </button>

        {open && <span id={`${uid}-tap`} hidden>Opens the cooking screen</span>}

        {/* Ellie, Dec 30: "make ingredients and steps full width". */}
        <div className="mx-5 mt-1">
          <DetailTabs label="Meal details" tab={tab} onTab={choose} panelId={open ? `${uid}-panel` : undefined} idFor={(t) => `${uid}-${t}`} />
        </div>

        {/* Ellie, Dec 30: "make it more clear when smthg is one vs 2 servings". Only on the open card, so the closed ones stay quiet. */}
        <Collapse open={open && (tab === "ingredients" ? rows.length > 0 : makes > 1)} reduced={reduced}>
          <p data-servings className="mx-5 pt-3 text-[13px] leading-5 text-fig">{tab === "ingredients" ? forServings(makes) : `Steps are for all ${makes} servings`}</p>
        </Collapse>

        {/* Feedback r1: a tap down here does what a tap on the button above does (that one is the keyboard path). */}
        <div onClick={tap} className="cursor-pointer">
          <Details items={rows} steps={meal.steps} notes={<Notes recipe={meal.recipeNotes} last={meal.lastNote} className="pt-3" />} tab={tab} open={open} reduced={reduced} panelId={`${uid}-panel`} tabId={`${uid}-${tab}`} />
        </div>

        <Collapse open={open} reduced={reduced}>
          {meal.variant && onSplit && (
            <button type="button" onClick={onSplit} className="mx-5 flex min-h-11 items-center rounded-sm text-[13px] leading-5 text-fig underline-offset-4 hover:underline focus-visible:outline-ink">
              Make it its own recipe
            </button>
          )}
          {/* Words, not an arrow (feedback r1: "I don't love the arrow"). */}
          <div className="relative">
            <button type="button" onClick={fold} className="flex h-14 w-full items-center justify-center rounded-none text-[13px] leading-5 text-fig hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink">
              Show less
            </button>
            {/* The way into cooking (Ellie, Dec 30: "should probably show up in bottom right corner instead of squishing the
                ingredient steps"). Only the open card has one, since every orb on the page keeps animating. */}
            {open && <VoiceLink href={cookPage} label="Start cooking" onOpen={grow} size={40} className="wheel-fade absolute right-3 bottom-2 size-12 focus-visible:outline-ink" />}
          </div>
        </Collapse>
      </div>
      {/* Feedback r9: no buttons on the card, the swipes do it. Keyboards and VoiceOver can't swipe, so the same three
          are here for them: unseen until focused, never in the way of a finger, and gone while the swipe shows its own. */}
      {!live && (
        <div role="group" aria-label="Meal actions" className="pointer-events-none absolute inset-x-5 bottom-1 z-10 flex justify-center gap-2">
          {(["done", "swap", "skip"] as const).map((k) => (
            <button
              key={k}
              type="button"
              data-card-action={k}
              disabled={exit !== null}
              onClick={run[k]}
              className="sr-only focus-visible:not-sr-only focus-visible:h-11 focus-visible:rounded-btn focus-visible:bg-white focus-visible:px-5 focus-visible:text-[15px] focus-visible:font-medium focus-visible:outline-ink"
            >
              {ACTIONS[k].label}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
