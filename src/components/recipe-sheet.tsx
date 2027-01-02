"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ChevronRight, X } from "lucide-react";
import { clsx } from "clsx";
import { mealTags } from "@/lib/meal-periods";
import type { RecipeWithCover } from "@/lib/queries";
import { loadRecipeForSheet } from "@/lib/recipe-sheet-actions";
import { FigPhoto } from "./fig";
import { Plate } from "./plate";
import { RecipeImage } from "./recipe-image";
import { DOTS_ROOM, PlateDots, PlatePhotos, usePlatePhotos } from "./plate-photos";
import { CaloriesSheet } from "./calories-sheet";
import { DeleteSheet, MealsSheet, PhotoSheet } from "./recipe-edit-sheets";
import { MacroLine, useMacros } from "./recipe-view";
import { InlineText, SheetIngredients, SheetSteps, linesOf, type IngredientEdits, type StepEdits } from "./recipe-fields";
import { DetailTabs, type DetailTab } from "./detail-tabs";
import { addIngredientLine, addSwap, chooseOption, removeIngredient, removeRecipe, restoreIngredient, setMealPeriods, setServings, toggleOption, updateIngredientLine, updateRecipeField } from "@/lib/actions";
import { splitOut, undoSplit } from "@/lib/plan/actions";
import { EASE_SHEET } from "@/lib/motion/curves";
import { flyPhoto, landPhoto } from "@/lib/motion/photo-flight";
import { createFlick } from "@/lib/flick";
import { plateFor } from "@/lib/plates";
import { platePhotos } from "@/lib/recipe-photos";
import { parseIngredientLine } from "@/lib/parse-ingredient";
import { afterTap, choiceSlots, nextPick, type Choice } from "@/lib/slots";
import type { Ingredient } from "@/db/schema";
import type { VariantLine } from "@/lib/plan/types";
import { TOAST_MS, TRY_AGAIN_MS } from "@/lib/toast";
import { useFocusTrap } from "./deck/use-focus-trap";
import { Stars } from "./week-checkin/made-card";

type Loaded = Awaited<ReturnType<typeof loadRecipeForSheet>>;
type Loaded2 = NonNullable<Loaded>;

/** Feedback r5: the iOS sheet curve takes this long to leave; the timer is only a backstop for `transitionend`. */
const EXIT_MS = 300;
const ENTER_MS = 420;

/** What the sheet can show before the rest arrives. The wheel knows all of it; Plan's log only the first three. */
export type SheetRecipe = Pick<RecipeWithCover, "id" | "title" | "imageUrl"> &
  Partial<Pick<RecipeWithCover, "coverPhotoUrl" | "mealPeriods" | "photoFocusX" | "photoFocusY" | "photoZoom" | "plate">>;

/** Something taken off the recipe, with what it takes to put it back. */
type Removed = { step: { index: number; text: string } } | { row: Ingredient; /** What was chosen among its swaps, before this and anything removed with it, earliest first. */ was: Choice[]; gone: Promise<boolean> };
/** `again`: these are what Undo couldn't put back, so the button tries them once more. */
type SheetToast = { text: string; removed?: Removed[]; again?: boolean; undo?(): void };

const labelOf = (r: Removed) => ("step" in r ? "a step" : (r.row.name ?? r.row.raw));
const removedText = (removed: Removed[]) => {
  if (removed.length === 1) return `Removed ${labelOf(removed[0])}`;
  const steps = removed.filter((r) => "step" in r).length;
  return `Removed ${removed.length} ${steps === 0 ? "ingredients" : steps === removed.length ? "steps" : "things"}`;
};

/**
 * Feedback r1: a recipe as a tall bottom sheet over the Recipes view (instead of a separate page), tinted like the meal cards.
 * Glides up; swipe the top down, tap the backdrop, press Escape or the close button to dismiss.
 */
export function RecipeSheet({ recipe, color, photo, tweaking, made, onMade, onClose }: {
  recipe: SheetRecipe;
  color: string;
  /** The round photo it was opened from, which travels into the sheet and back. */
  photo?(): HTMLElement | null;
  /** Opened after a meal, from its rating or once it's on the wheel: asks for changes, opens on the steps, and can't be deleted, which would take the meal just made with it. */
  tweaking?: "rated" | "added";
  /**
   * The time it was made that it was opened from. Shows the day and its stars; tapping them closes the recipe and calls `onRate`. `onWheel` when it isn't on the wheel yet.
   * Can't be deleted from here either: that would take every time it was made with it.
   */
  made?: { date: string; rating: number | null; onRate(): void; onWheel?(): void };
  /** Asks whether she made it, plan or no plan. Closes the recipe first. */
  onMade?(): void;
  onClose(): void;
}) {
  const { id } = recipe;
  const [data, setData] = useState<Loaded | "missing" | null>(null);
  const [shown, setShown] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [tab, setTab] = useState<DetailTab>(tweaking ? "steps" : "ingredients");
  const [toast, setToast] = useState<SheetToast | null>(null);
  // Shown at once and saved behind. The loaded recipe keeps its saved count, which a fixed calorie total is split by.
  const [count, setCount] = useState<number | null>(null);
  const [editing, setEditing] = useState<"photo" | "meals" | "calories" | "delete" | null>(null);
  const router = useRouter();
  const uid = useId();
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef<{ y: number; flick: ReturnType<typeof createFlick>; from: number } | null>(null);
  const closing = useRef(false);
  // What opens once it has slid away.
  const next = useRef<(() => void) | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const ownPhoto = () => panel.current?.querySelector<HTMLElement>("[data-recipe-photo]") ?? null;
  const finish = () => {
    clearTimeout(timer.current);
    onClose();
    next.current?.();
  };
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    // Anything still being typed saves when it loses focus, and a swipe or a tap outside doesn't always take it.
    if (panel.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    start.current = null;
    // Scrolled out of sight, the photo just leaves with the sheet.
    if (!scrolled) flyPhoto(ownPhoto(), photo?.() ?? null, { ms: EXIT_MS, easing: EASE_SHEET });
    setShown(false);
    setDragY(null);
    timer.current = setTimeout(finish, EXIT_MS + 100);
  };

  useEffect(() => {
    let live = true;
    loadRecipeForSheet(id).then((d) => live && setData(d ?? "missing"), () => live && setData("missing"));
    // Two frames: the off-screen position has to be painted once or there's nothing to slide from.
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        if (closing.current) return;
        const [el, own] = [panel.current, ownPhoto()];
        if (el && own) {
          // Where it will be once the sheet is up, not where the sliding sheet has it now.
          const now = own.getBoundingClientRect();
          const below = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
          flyPhoto(photo?.() ?? null, own, { ms: ENTER_MS, easing: EASE_SHEET, at: new DOMRect(now.x, now.y - below, now.width, now.height) });
        }
        setShown(true);
        panel.current?.focus({ preventScroll: true });
      });
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `photo` is only looked up as it opens
  }, [id]);

  useFocusTrap(panel);

  useEffect(() => {
    // A small sheet open over this one takes the Escape itself.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !panel.current?.querySelector('[role="dialog"]') && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loaded = data && data !== "missing" ? data : null;
  const full = loaded?.recipe;
  // What's just been loaded or changed here wins over what the page behind knew.
  const shots = full ? platePhotos(full.photos, full.imageUrl) : [recipe.coverPhotoUrl ?? recipe.imageUrl].flatMap((url) => url ?? []);
  const image = shots[0] ?? null;
  const turning = usePlatePhotos(shots.length);
  const { photoFocusX: x = 50, photoFocusY: y = 50, photoZoom: zoom = 1 } = full ?? recipe;
  const plate = plateFor(full ?? recipe);
  const periods = full?.mealPeriods ?? recipe.mealPeriods ?? [];
  const tags = mealTags(periods);
  const canChangePhoto = !!loaded && (!!image || loaded.uploadsEnabled);
  const changePhoto = () => {
    // The photo sheet changes the main photo, so that's the one to have on the plate.
    turning.go(0);
    setEditing("photo");
  };
  // The recipe's own name: a planned meal can be called something else ("Leftover chili").
  const [renamed, setRenamed] = useState<string | null>(null);
  const title = renamed ?? full?.title ?? recipe.title;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast((c) => (c === toast ? null : c)), toast.again ? TRY_AGAIN_MS : TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  /** Saves of the steps still on their way: what the last one that worked saved, and who to tell if the rest don't. */
  const stepSaves = useRef({ last: 0, waiting: 0, saved: null as string | null, lost: [] as (() => void)[] });
  const reload = async () => {
    const d = await loadRecipeForSheet(id);
    if (d) setData(d);
  };
  const patch = (change: (r: Loaded2["recipe"]) => Partial<Loaded2["recipe"]>) =>
    setData((d) => (d && d !== "missing" ? { ...d, recipe: { ...d.recipe, ...change(d.recipe) } } : d));
  const rowsNow = (change: (rows: Ingredient[]) => Ingredient[]) => patch((r) => ({ ingredients: change(r.ingredients) }));
  /** Everything removed while the message is up shares its one Undo. */
  const showRemoved = (one: Removed) =>
    setToast((t) => {
      const removed = [...(t?.removed ?? []), one];
      return { text: removedText(removed), removed };
    });
  /** Says a change wasn't saved. What was removed before it keeps its Undo; `one` is the removal that failed, if it was one. */
  const notSaved = (one?: Removed) =>
    setToast((t) => {
      const removed = (t?.removed ?? []).filter((r) => r !== one);
      return removed.length ? { text: `Didn’t save. ${removedText(removed)}`, removed } : { text: "Couldn’t save that. Try again." };
    });
  const failed = (undo?: () => void) => () => {
    undo?.();
    notSaved();
  };

  /** One choice replaces the other: shown at once, saved behind the scenes, put back if that fails. */
  const choose = (option: Ingredient) => {
    if (!loaded) return;
    const before = loaded.recipe.ingredients;
    const slot = choiceSlots(before).find((s) => s.options.some((o) => o.id === option.id));
    if (!slot) return;
    const chosen = new Set(afterTap(slot.options, option.id));
    if (slot.options.every((o) => o.selected === chosen.has(o.id))) return;
    const ids = new Set(slot.options.map((o) => o.id));
    const put = (pick: (row: Ingredient) => Ingredient) => rowsNow((rows) => rows.map(pick));
    put((row) => (ids.has(row.id) ? { ...row, selected: chosen.has(row.id) } : row));
    const was = new Map(slot.options.map((o) => [o.id, o.selected]));
    chooseOption(option.id, id).catch(failed(() => put((row) => (was.has(row.id) ? { ...row, selected: was.get(row.id)! } : row))));
  };

  const inPlace = (rows: Ingredient[]) => [...rows].sort((a, b) => a.position - b.position || a.id - b.id);
  const edits: IngredientEdits = {
    choose,
    change: (row, line) => {
      const put = (r: Ingredient) => rowsNow((rows) => rows.map((x) => (x.id === row.id ? r : x)));
      const { raw, quantity, unit, name, note } = parseIngredientLine(line);
      put({ ...row, raw, quantity, unit, name, note, caloriesOverride: null });
      updateIngredientLine(row.id, id, line).catch(failed(() => put(row)));
    },
    add: (line) => {
      addIngredientLine(id, line).then((row) => row && rowsNow((rows) => [...rows, row]), failed());
    },
    include: (row) => {
      const put = (selected: boolean) => rowsNow((rows) => rows.map((r) => (r.id === row.id ? { ...r, selected } : r)));
      put(true);
      toggleOption(row.id, id).catch(failed(() => put(false)));
    },
    addSwap: (row, line) => void addSwap(row.id, id, line).then(reload).catch(failed()),
    remove: (row) => {
      // The chosen one gone, another takes its place, so the ingredient doesn't drop out of the recipe.
      const next = loaded && nextPick(loaded.recipe.ingredients, row.id);
      const pick = (rows: Ingredient[], selected: boolean) => rows.map((r) => (r.id === next?.id ? { ...r, selected } : r));
      rowsNow((rows) => pick(rows.filter((r) => r.id !== row.id), true));
      const back = () => rowsNow((rows) => inPlace([...pick(rows, false), row]));
      const one: Removed = {
        row,
        was: choiceSlots(loaded?.recipe.ingredients ?? []).flatMap((s) => (s.options.some((o) => o.id === row.id) ? [s.options.map(({ id, selected }) => ({ id, selected }))] : [])),
        gone: removeIngredient(row.id, id).then(() => true, () => {
          back();
          notSaved(one);
          return false;
        }),
      };
      showRemoved(one);
    },
  };

  const saveSteps = (change: (steps: string[]) => string[], onPutBack: () => void = notSaved) => {
    const before = full?.method ?? null;
    const method = change(linesOf(before)).join("\n");
    patch(() => ({ method }));
    const saves = stepSaves.current;
    if (!saves.waiting++) saves.saved = before;
    const mine = ++saves.last;
    updateRecipeField(id, "method", method)
      .then(
        () => {
          saves.saved = method;
          saves.lost = [];
        },
        () => {
          saves.lost.push(onPutBack);
          // Changed again since: that save carries this change too. If it fails as well, both are told.
          if (saves.last !== mine) return;
          patch(() => ({ method: saves.saved }));
          saves.lost.splice(0).forEach((tell) => tell());
        },
      )
      .finally(() => void saves.waiting--);
  };
  const stepEdits: StepEdits = {
    change: (index, text) => saveSteps((s) => s.map((x, i) => (i === index ? text : x))),
    add: (text) => saveSteps((s) => [...s, text]),
    note: (text) => {
      const before = full?.notes ?? null;
      patch(() => ({ notes: text || null }));
      updateRecipeField(id, "notes", text).catch(failed(() => patch((r) => ({ notes: (r.notes ?? "") === text ? before : r.notes }))));
    },
    remove: (index) => {
      const text = linesOf(full?.method ?? null)[index];
      const one: Removed = { step: { index, text } };
      saveSteps((s) => s.filter((_, i) => i !== index), () => notSaved(one));
      showRemoved(one);
    },
  };
  // Last one out, first one back, so every place still means what it did when the thing was removed.
  // Feedback r8b: only what was removed comes back, not the whole method, so what was rewritten since stays.
  const undoRemoved = () => {
    const taken = toast?.removed;
    if (!taken) return;
    const last = taken.toReversed();
    setToast(null);
    const steps = last.flatMap((r) => ("step" in r ? [r.step] : []));
    const stillOut = (out: Removed[]) =>
      setToast((t) => {
        const removed = [...out, ...(t?.removed ?? [])];
        // Something else was removed meanwhile: it keeps its Undo, which now covers these too.
        if (t?.removed && !t.again) return { text: `Didn’t save. ${removedText(removed)}`, removed };
        return { text: removed.length === 1 ? `Couldn’t put back ${labelOf(removed[0])}` : `Couldn’t put back ${removed.length}`, removed, again: true };
      });
    if (steps.length) saveSteps((s) => steps.reduce((all, { index, text }) => all.toSpliced(index, 0, text), s), () => stillOut(taken.filter((r) => "step" in r)));
    void (async () => {
      const out: Removed[] = [];
      for (const r of last) {
        if ("step" in r || !(await r.gone)) continue;
        // One that won't come back doesn't keep the others out, and can be tried again.
        const was = taken.flatMap((x) => ("row" in x && x.was.some((c) => c.some((o) => o.id === r.row.id)) ? x.was : []));
        const back = await restoreIngredient(id, r.row, was).catch(() => null);
        if (!back) {
          out.unshift({ ...r, was });
          continue;
        }
        const chosen = new Map(back.chosen.map((o) => [o.id, o.selected]));
        rowsNow((rows) => inPlace([...rows.filter((x) => x.id !== back.row.id), back.row].map((x) => ({ ...x, selected: chosen.get(x.id) ?? x.selected }))));
      }
      if (out.length) stillOut(out);
    })();
  };

  /** Figg guessed wrong: this variant is a recipe of its own. */
  const [splitting, setSplitting] = useState(false);
  const splitVariant = async (v: VariantLine) => {
    if (splitting) return;
    setSplitting(true);
    const put = (change: (all: VariantLine[]) => VariantLine[]) => setData((d) => (d && d !== "missing" ? { ...d, variants: change(d.variants) } : d));
    try {
      const made = await splitOut(v.mealId);
      put((all) => all.filter((x) => x.mealId !== v.mealId));
      setToast({
        text: "Now its own recipe",
        undo: () => {
          setToast(null);
          undoSplit(made).then(reload, () => setToast({ text: "Couldn’t undo that. Try again." }));
        },
      });
    } catch {
      failed()();
    } finally {
      setSplitting(false);
    }
  };

  const changeMeals = (next: string[]) => {
    patch(() => ({ mealPeriods: next }));
    setMealPeriods(id, next).catch(failed(() => patch(() => ({ mealPeriods: periods }))));
  };
  const remove = async () => {
    try {
      await removeRecipe(id);
      close();
    } catch {
      setEditing(null);
      failed()();
    }
  };

  const changeServings = (n: number) => {
    const next = Math.min(99, Math.max(1, n));
    const before = count;
    setCount(next);
    setServings(id, next).catch(failed(() => setCount(before)));
  };

  return (
    // Feedback r5: the tap-to-dismiss lives here because the focus trap makes the backdrop inert, so it never got the tap.
    <div className="fixed inset-0 z-50" onClick={(e) => !panel.current?.contains(e.target as Node) && close()}>
      <div
        aria-hidden
        className={clsx(
          "absolute inset-0 bg-black/25 transition-opacity ease-[cubic-bezier(0.32,0.72,0,1)]",
          shown ? "opacity-100 duration-[420ms]" : "opacity-0 duration-300",
          "motion-reduce:duration-150",
        )}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onTransitionEnd={(e) => {
          if (closing.current && e.target === e.currentTarget) finish();
        }}
        className={clsx(
          "absolute inset-x-0 top-[10dvh] bottom-0 mx-auto flex max-w-md flex-col overflow-hidden rounded-t-[28px] text-ink outline-none",
          // Feedback r5: iOS sheet curve, 420ms in and 300ms out. Reduced motion only fades.
          dragY === null && "transition-[transform,opacity] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:duration-150",
          shown ? "duration-[420ms]" : "duration-300",
          dragY === null && (shown ? "[transform:translateY(0)]" : "[transform:translateY(100%)] motion-reduce:opacity-0"),
          dragY === null && "motion-reduce:![transform:none]",
        )}
        style={{ backgroundColor: color, ...(dragY !== null ? { transform: `translateY(${dragY}px)` } : null) }}
      >
        {/*
          Handle and close: drag down to dismiss. Feedback r5: this bar floats over the content so it takes no band
          of its own. It only gets a ground once content scrolls under it.
        */}
        <div
          className="absolute inset-x-0 top-0 z-10 flex h-[60px] touch-none items-start justify-end px-2 pt-3"
          style={{ backgroundImage: scrolled ? `linear-gradient(${color} calc(100% - 12px), transparent)` : undefined }}
          onPointerDown={(e) => {
            if (closing.current || (e.target as HTMLElement).closest("button")) return;
            // Where the sheet is right now, so catching it mid-opening doesn't jump.
            landPhoto();
            const from = new DOMMatrixReadOnly(getComputedStyle(panel.current!).transform).m42;
            start.current = { y: e.clientY, flick: createFlick(), from };
            if (from > 0.5) setDragY(from);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const s = start.current;
            if (!s) return;
            s.flick.add(e.clientY, performance.now());
            setDragY(Math.max(0, s.from + e.clientY - s.y));
          }}
          onPointerUp={(e) => {
            const s = start.current;
            start.current = null;
            if (!s) return;
            const dy = e.clientY - s.y;
            const v = s.flick.speed(performance.now());
            if (dy > 110 || (v > 0.6 && dy > 30)) close();
            else setDragY(null);
          }}
          onPointerCancel={() => {
            start.current = null;
            setDragY(null);
          }}
        >
          <div aria-hidden className="pointer-events-none absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-black/20" />
          {/* Feedback r8: no Edit button; everything below is edited where it stands. */}
          <button type="button" onClick={close} aria-label="Close" className="flex size-11 items-center justify-center rounded-full hover:opacity-60">
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        <div
          onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]"
        >
          {/*
            Feedback r6: "image on the left and then the title, tags, and calorie information on the right ... almost like a
            profile". Photo, name and tags come from the wheel's data, so nothing moves when the rest arrives.
          */}
          {tweaking && (
            <div className="pt-6 pr-12">
              <h2 className="text-[20px] leading-7 font-medium text-ink">Any tweaks for next time?</h2>
              {tweaking === "added" && <p className="text-[15px] leading-5 text-fig">It’s on your wheel.</p>}
            </div>
          )}
          <header className={clsx("flex items-center gap-4 transition-[padding] duration-200 ease-out motion-reduce:transition-none", tweaking ? "pt-5" : "pt-[60px]", shots.length > 1 && DOTS_ROOM)}>
            <div data-recipe-photo className="relative shrink-0 rounded-full">
              <button
                type="button"
                aria-label={image ? "Change photo" : "Add photo"}
                disabled={!canChangePhoto}
                onClick={changePhoto}
                className="meal-photo relative isolate flex size-[104px] shrink-0 items-center justify-center overflow-hidden focus-visible:outline-ink"
              >
                <Plate name={plate}>
                  {image ? <RecipeImage src={image} sizes="120px" eager draggable={false} crop={{ x, y, zoom }} /> : (
                    <FigPhoto />
                  )}
                </Plate>
              </button>
              {shots.length > 1 && (
                <>
                  <PlatePhotos photos={shots} crop={{ x, y, zoom }} turning={turning} onTap={canChangePhoto ? changePhoto : undefined} />
                  <PlateDots count={shots.length} turning={turning} />
                </>
              )}
              {!image && canChangePhoto && (
                <span aria-hidden className="pointer-events-none absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full bg-fig text-white">
                  <Camera size={16} strokeWidth={1.75} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 aria-label={title}>
                <InlineText
                  label="Recipe name"
                  value={title}
                  // A recipe needs a name: emptied, the old one comes back.
                  onSave={(next) => {
                    if (!next) return false;
                    const before = renamed;
                    setRenamed(next);
                    updateRecipeField(id, "title", next).catch(failed(() => setRenamed(before)));
                  }}
                  // Feedback r9: the title "shouldn't be able to go like 3 lines down"; two lines stand as tall as the photo.
                  twoLines
                  className="w-full text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-ink"
                />
              </h2>
              {(tags.length > 0 || full) && (
                <button type="button" disabled={!full} aria-label={`Meals: ${tags.join(", ") || "none"}. Change`} onClick={() => setEditing("meals")} className="-mb-2 flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg py-2 text-left focus-visible:outline-ink">
                  {!tags.length && <span className="rounded-lg bg-white/60 px-2.5 py-1 text-xs leading-4 font-semibold text-ink/75">Add a meal</span>}
                  {tags.map((tag) => (
                    <span key={tag} className="rounded-lg bg-white/60 px-2.5 py-1 text-xs leading-4 font-semibold text-ink/75">
                      {tag}
                    </span>
                  ))}
                </button>
              )}
              {/* Feedback r9: "editing calorie information needs to be here somewhere". */}
              <button type="button" disabled={!loaded} onClick={() => setEditing("calories")} className="-mb-2 flex min-h-10 items-center gap-0.5 rounded-lg py-2 text-left text-[13px] leading-5 text-fig tabular-nums hover:text-ink focus-visible:outline-ink">
                {loaded && (
                  <>
                    <span className="sr-only">Edit calories: </span>
                    <span>
                      <MacroLine recipe={loaded.recipe} rows={loaded.recipe.ingredients} servings={count ?? loaded.recipe.servings} learnedFoods={loaded.learnedFoods} />
                    </span>
                    <ChevronRight aria-hidden size={14} strokeWidth={2} className="shrink-0" />
                  </>
                )}
              </button>
            </div>
          </header>

          {/* Ellie, Dec 27: "clicking on the recipe should pull up the recipe first not ur rating". The rating is one tap further in. */}
          {made && (
            <button
              type="button"
              aria-label={`${made.rating ? "Change rating" : "Rate"}: ${title}`}
              onClick={() => {
                next.current = made.onRate;
                close();
              }}
              className="mt-4 flex min-h-12 w-full items-center gap-2 rounded-btn bg-white/60 px-4 text-left text-[15px] leading-5 font-medium text-ink hover:bg-white/80 focus-visible:outline-ink"
            >
              <span className="flex-1">Made {new Date(`${made.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
              {made.rating ? <Stars rating={made.rating} /> : <span className="text-fig">Rate</span>}
              <ChevronRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-fig" />
            </button>
          )}
          {made?.onWheel && (
            <button
              type="button"
              onClick={() => {
                next.current = made.onWheel;
                close();
              }}
              className="mt-2 flex min-h-12 w-full items-center gap-2 rounded-btn bg-white/60 px-4 text-left text-[15px] leading-5 font-medium text-ink hover:bg-white/80 focus-visible:outline-ink"
            >
              <span className="flex-1">Add to your wheel</span>
              <ChevronRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-fig" />
            </button>
          )}

          {/* Ellie, Dec 31: a friend who only keeps recipes still has meals to show. */}
          {onMade && (
            <button
              type="button"
              onClick={() => {
                next.current = onMade;
                close();
              }}
              className="mt-4 h-12 w-full rounded-btn bg-fig text-[15px] leading-5 font-medium text-white hover:opacity-90 focus-visible:outline-ink"
            >
              I made this
            </button>
          )}

          <DetailTabs label="Recipe details" className="mt-4" tab={tab} onTab={setTab} panelId={`${uid}-panel`} idFor={(t) => `${uid}-${t}`} />
          <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${tab}`} aria-busy={data === null} className="pt-2">
            {loaded ? (
              <div key={tab} className="transition-opacity duration-200 ease-out starting:opacity-0">
                {tab === "ingredients" ? (
                  <SheetIngredients
                    rows={loaded.recipe.ingredients}
                    servings={count ?? loaded.recipe.servings}
                    onServings={changeServings}
                    edits={edits}
                    variants={loaded.variants}
                    onSplit={{ busy: splitting, run: (v) => void splitVariant(v) }}
                  />
                ) : (
                  <SheetSteps method={loaded.recipe.method} notes={loaded.recipe.notes} lastNote={loaded.lastNote} edits={stepEdits} />
                )}
              </div>
            ) : data === "missing" ? (
              <p className="py-10 text-center text-[15px] text-ink/75">Couldn&apos;t open that recipe.</p>
            ) : null}
          </div>
          {loaded && !tweaking && !made && (
            <button type="button" onClick={() => setEditing("delete")} className="mt-4 flex min-h-11 w-max items-center rounded-sm text-[13px] leading-5 text-fig underline-offset-4 hover:underline focus-visible:outline-ink">
              Delete recipe
            </button>
          )}
        </div>
        {tweaking && (
          <div className="shrink-0 px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <button type="button" onClick={close} className="h-12 w-full rounded-btn bg-fig text-[15px] font-medium text-white hover:opacity-90 focus-visible:outline-ink">
              Done
            </button>
          </div>
        )}
        <div role="status" className="pointer-events-none absolute inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] flex justify-center px-5">
          {toast && (
            <div className="wheel-fade pointer-events-auto flex min-h-[52px] max-w-full items-center gap-3 rounded-toast bg-ink py-1 pr-1 pl-5 text-white">
              <span className={clsx("truncate text-[15px] leading-5", !toast.removed && !toast.undo && "pr-4")}>{toast.text}</span>
              {(toast.removed || toast.undo) && (
                <button type="button" onClick={toast.undo ?? undoRemoved} className="h-11 shrink-0 rounded-btn px-4 text-[15px] font-medium text-white hover:bg-white/15 focus-visible:outline-white">
                  {toast.again ? "Try again" : "Undo"}
                </button>
              )}
            </div>
          )}
        </div>
        {loaded && editing === "photo" && (
          <PhotoSheet
            recipeId={id}
            src={image}
            crop={{ x, y, zoom }}
            plate={plate}
            uploads={loaded.uploadsEnabled}
            onSaved={async () => {
              await reload();
              // An upload isn't a server action, so the page behind has to be told.
              router.refresh();
            }}
            onClose={() => setEditing(null)}
          />
        )}
        {editing === "meals" && <MealsSheet value={periods} onChange={changeMeals} onClose={() => setEditing(null)} />}
        {editing === "delete" && <DeleteSheet onDelete={remove} onClose={() => setEditing(null)} />}
        {loaded && editing === "calories" && <Calories loaded={loaded} servings={count ?? loaded.recipe.servings} onSaved={reload} onClose={() => setEditing(null)} />}
      </div>
    </div>
  );
}

function Calories({ loaded: { recipe, learnedFoods }, servings, onSaved, onClose }: { loaded: Loaded2; servings: number; onSaved(): Promise<void>; onClose(): void }) {
  const { isEstimated, calories } = useMacros(recipe, recipe.ingredients, servings, learnedFoods);
  return (
    <CaloriesSheet
      recipeId={recipe.id}
      ingredients={recipe.ingredients}
      servings={servings}
      learnedFoods={learnedFoods}
      total={calories}
      source={isEstimated ? "ingredients" : recipe.nutritionSource === "manual" ? "manual" : "site"}
      onSaved={onSaved}
      onClose={onClose}
    />
  );
}
