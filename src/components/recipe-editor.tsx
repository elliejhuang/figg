"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Plus, X } from "lucide-react";
import { AlreadySaved } from "./already-saved";
import { SimilarRecipe } from "./similar-recipe";
import { FoodIcon } from "./food-icons";
import { clsx } from "clsx";
import {
  deleteRecipe,
  saveRecipe,
  setPlate,
  type RecipeInput,
} from "@/lib/actions";
import { findSavedRecipe, findSimilarRecipe, mergeIntoSaved } from "@/lib/plan/actions";
import type { NewDish, SavedTwin, Similar } from "@/lib/plan/types";
import { estimateMacros, type LearnedFoods } from "@/lib/nutrition";
import { ADD_INGREDIENT } from "./recipe-fields";
import { joinAmount, parseIngredientLine, splitAmount } from "@/lib/parse-ingredient";
import { selectedLines, type DraftSlot } from "@/lib/slots";
import { CENTRE, PhotoCropper } from "./photo-crop";
import { Plate } from "./plate";
import type { PlateName } from "@/lib/plates";
import { leaveAfterSave, uploadCoverPhoto } from "@/lib/photo-upload";

/** Everything the editor carries, so nothing an import brought in is lost on save. */
export type EditorDraft = Omit<RecipeInput, "id" | "ingredientLines" | "slots"> & {
  slots: DraftSlot[];
};

export const EMPTY_DRAFT: EditorDraft = {
  title: "",
  imageUrl: null,
  sourceUrl: null,
  sourceName: null,
  servings: 1,
  prepMinutes: null,
  cookMinutes: null,
  tags: [],
  method: "",
  notes: "",
  nutrition: null,
  nutritionSource: null,
  mealPeriods: [],
  photoCrop: { x: 50, y: 50, zoom: 1 },
  slots: [],
};

// The Add screen's own labels — "Snack" here, where it names one recipe.
const MEALS = [
  { key: "breakfast", label: "Breakfast", icon: "breakfast" },
  // Feedback r6: two chips for one shared pool, so they go on and off together.
  { key: "main", label: "Lunch", icon: "lunch" },
  { key: "main", label: "Dinner", icon: "dinner" },
  { key: "snack", label: "Snack", icon: "snack" },
] as const;

const PILL = "rounded-btn-sm px-3.5 py-[7px] text-[15px] leading-[18px] border-[1.5px]";

/**
 * Add and Edit are the same screen: a photo (and where its circle crops), a
 * name, which meals it's for, then the ingredients — any of which can carry
 * swaps — and how you make it.
 */
export function RecipeEditor({
  initial,
  initialPhoto,
  recipeId,
  coverUrl = null,
  uploadsEnabled,
  learnedFoods,
  mode,
  header,
  corner,
  plate,
  sheet = false,
  onDirty,
  onClose,
  onSaved,
}: {
  initial: EditorDraft;
  /** A photo picked before it opened. Whoever made its address lets go of it. */
  initialPhoto?: { file: File; url: string };
  recipeId?: number;
  /** The photo on screen now — an uploaded cover beats the source's image. */
  coverUrl?: string | null;
  uploadsEnabled: boolean;
  learnedFoods: LearnedFoods;
  mode: "new" | "edit" | "import";
  /** Shown under the top bar: on the New screen, the ways to bring a recipe in. */
  header?: ReactNode;
  /** Shown top right until there's a photo: on the New screen (phone), "Import recipe". */
  corner?: ReactNode;
  /** The plate the photo sits on here, and is saved on. */
  plate: PlateName;
  /** In the "Add a recipe" sheet, which has its own way out: no top bar, and the plate half out of its top edge. */
  sheet?: boolean;
  /** Whether there's anything to lose by closing. */
  onDirty?(dirty: boolean): void;
  onClose: () => void;
  onSaved: (id: number, meals: string[]) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [photo, setPhoto] = useState<File | null>(initialPhoto?.file ?? null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  // A recipe she has already, when this one repeats it, and the ones she chose to add again anyway.
  const router = useRouter();
  const [twin, setTwin] = useState<{ saved: SavedTwin; saving: boolean } | null>(null);
  const addAnyway = useRef(new Set<number>());
  // One that's close to it, to merge with or not. Asked once: after that it's its own recipe.
  const [similar, setSimilar] = useState<Similar | null>(null);
  const asked = useRef(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const made = useMemo(() => (photo && photo !== initialPhoto?.file ? URL.createObjectURL(photo) : null), [photo, initialPhoto]);
  useEffect(() => () => void (made && URL.revokeObjectURL(made)), [made]);
  const preview = made ?? (photo ? initialPhoto?.url : null);
  const shownPhoto = preview ?? coverUrl ?? draft.imageUrl ?? null;

  // An import is a repeat before anything is typed, so say so as soon as it's read.
  useEffect(() => {
    if (mode !== "import") return;
    let stale = false;
    findSavedRecipe(initial.title, initial.sourceUrl ?? null)
      .then((saved) => saved && !stale && setTwin({ saved, saving: false }))
      .catch(() => {}); // Save asks again.
    return () => void (stale = true);
  }, [mode, initial]);

  const set = <K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // A total from the recipe site, or one you typed in, stays authoritative;
  // anything else is added up live.
  const fixedTotal = draft.nutritionSource === "imported" || draft.nutritionSource === "manual";
  const kcal = useMemo(() => {
    if (fixedTotal && draft.nutrition?.calories != null) {
      return draft.nutrition.calories;
    }
    const estimate = estimateMacros(
      selectedLines(draft.slots).map(parseIngredientLine),
      draft.servings,
      learnedFoods,
    );
    return estimate.matched > 0 ? estimate.perServing.calories : null;
  }, [draft.slots, draft.servings, draft.nutrition, fixedTotal, learnedFoods]);

  const dirty =
    photo !== null || JSON.stringify(draft) !== JSON.stringify(initial);

  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);

  const close = () => {
    if (dirty && !confirm("Discard your changes?")) return;
    onClose();
  };

  const asNew = (): NewDish => ({ title: draft.title, servings: draft.servings, slots: draft.slots, method: draft.method ?? null, mealPeriods: draft.mealPeriods ?? [], sourceUrl: draft.sourceUrl ?? null });

  const merge = ({ saved }: Similar) =>
    startTransition(async () => {
      try {
        await mergeIntoSaved(saved.id, asNew());
      } catch {
        setSimilar(null);
        setError("Couldn’t merge them. Try again.");
        return;
      }
      setSimilar(null);
      // Merging again is safe, so that's how a photo that didn't go is retried.
      const lost = photo && (await uploadCoverPhoto(saved.id, photo, fetch, "They’re merged, but the photo didn’t upload. Save again to retry.", !saved.photoUrl));
      if (lost) return setError(lost);
      onSaved(saved.id, draft.mealPeriods ?? []);
    });

  const save = () =>
    startTransition(async () => {
      setError(null);
      if (!draft.mealPeriods?.length) {
        setError("Pick at least one tag — Breakfast, Lunch, Dinner or Snack.");
        return;
      }

      if (!recipeId && !savedId) {
        // Not being able to look must not cost her the recipe, so then it just saves.
        const saved = await findSavedRecipe(draft.title, draft.sourceUrl ?? null).catch(() => null);
        if (saved && !addAnyway.current.has(saved.id)) {
          setTwin({ saved, saving: true });
          return;
        }
        if (!saved && !asked.current) {
          const near = await findSimilarRecipe(asNew()).catch(() => null);
          if (near) {
            setSimilar(near);
            return;
          }
        }
      }

      let id: number;
      try {
        id = await saveRecipe({
          ...draft,
          id: recipeId ?? savedId ?? undefined,
          ingredientLines: selectedLines(draft.slots),
          slots: draft.slots,
          // Anything the source published stays; an estimate is recomputed
          // from whatever the slots now say.
          nutrition: fixedTotal ? draft.nutrition : null,
          nutritionSource: fixedTotal ? draft.nutritionSource : null,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't save that recipe.");
        return;
      }

      // It stays on the plate she saw it on. The recipe is saved either way, so a miss only changes the rim.
      if (!recipeId) await setPlate(id, plate).catch(() => {});

      if (photo) {
        const uploadError = await uploadCoverPhoto(id, photo);
        if (!leaveAfterSave(uploadError)) {
          // The recipe is saved; stay here so the message can be read, and
          // remember its id so saving again updates it rather than adding a copy.
          setSavedId(id);
          setError(uploadError);
          return;
        }
      }
      onSaved(id, draft.mealPeriods ?? []);
    });

  return (
    <div>
      {twin && (
        <AlreadySaved
          twin={twin.saved}
          onOpen={() => router.push(`/recipes/${twin.saved.id}`)}
          onAdd={() => {
            addAnyway.current.add(twin.saved.id);
            setTwin(null);
            if (twin.saving) save();
          }}
          onClose={() => setTwin(null)}
        />
      )}
      {similar && (
        <SimilarRecipe
          similar={similar}
          name={draft.title.trim()}
          photo={preview ?? null}
          busy={pending}
          onMerge={() => merge(similar)}
          onSkip={() => {
            asked.current = true;
            setSimilar(null);
            save();
          }}
          onClose={() => setSimilar(null)}
        />
      )}
      {/* Phone-only note: redundant on the New screen, where Close has no
          other reason to exist and Save was already a full-width button of
          its own below — dropped there instead of leaving an empty gap. Kept
          on phone for Edit too, now that Save there is this hugging button
          rather than the bottom one. */}
      {!sheet && <div
        className={clsx("mb-4 flex items-center justify-between", mode === "edit" && "-mt-1")}
      >
        <button
          onClick={close}
          aria-label="Close"
          className="icon-btn"
        >
          <X size={20} strokeWidth={1.75} />
        </button>
        {!shownPhoto && corner}
        <button
          onClick={save}
          disabled={pending}
          className={clsx(
            "items-center gap-1.5 rounded-btn bg-fig px-5 py-[11px] text-[15px] leading-[18px] font-semibold text-white disabled:opacity-60",
            mode === "edit" ? "flex" : "hidden sm:flex",
          )}
        >
          {pending && <Loader2 size={14} className="animate-spin" />}
          Save
        </button>
      </div>}

      {header}

      {(shownPhoto || uploadsEnabled) && (
        <div className={clsx("flex flex-col items-center gap-2", sheet && "-mt-[112px]")}>
          {/* Feedback r9: one round photo, placed right here, instead of a wide one with a small circle under it. */}
          {shownPhoto ? (
            <>
              <PhotoCropper src={shownPhoto} crop={draft.photoCrop ?? CENTRE} onChange={(crop) => set("photoCrop", crop)} plate={plate} size={sheet ? 132 : undefined} />
              {uploadsEnabled && (
                <button onClick={() => fileRef.current?.click()} className="flex min-h-11 items-center gap-1.5 rounded-btn bg-stone px-5 text-[15px] leading-5 font-semibold">
                  <Camera size={14} strokeWidth={2.2} />
                  Change photo
                </button>
              )}
            </>
          ) : (
            // Ellie, Dec 27: "it should be in a circle with the borders". An empty plate, waiting for its photo.
            <button type="button" onClick={() => fileRef.current?.click()} className="relative size-44 rounded-full transition-transform active:scale-[0.98]">
              <Plate name={plate}>
                <span className="flex flex-col items-center gap-1.5 text-[15px] leading-5 font-medium text-fig">
                  <Camera aria-hidden size={28} strokeWidth={1.75} />
                  Add photo
                </span>
              </Plate>
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setPhoto(file);
                // A new photo starts its circle in the middle again.
                set("photoCrop", CENTRE);
              }
              e.target.value = "";
            }}
          />
        </div>
      )}

      <div className={clsx("pt-5 pb-4", sheet && "text-center")}>
        <input
          value={draft.title}
          onChange={(e) => set("title", e.target.value)}
          aria-label="Recipe name"
          placeholder="Recipe name"
          // Named already in the sheet: the keyboard would only cover what's next.
          autoFocus={mode === "new" && !initial.title}
          className={clsx("w-full bg-transparent text-[28px] leading-9 font-medium tracking-[-0.02em] caret-faint outline-none placeholder:text-faint", sheet && "text-center max-[359px]:text-[24px]")}
        />
        {sheet && mode === "import" && <p className="mt-1 text-[14px] leading-5 text-secondary">Tap anything to change it</p>}
      </div>

      <div className="mb-6">
        <span className="eyebrow mb-2 block leading-4">Meal</span>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Meals">
          {MEALS.map(({ key, label, icon }) => {
            const meals = draft.mealPeriods ?? [];
            const on = meals.includes(key);
            return (
              <button
                key={label}
                onClick={() =>
                  set("mealPeriods", on ? meals.filter((m) => m !== key) : [...meals, key])
                }
                aria-pressed={on}
                // Phone-only note: same corner radius as .field (the text
                // inputs), rather than .chip's own full pill — back to the
                // pill shape at sm+, where .chip is also how the desktop
                // header's Scan photo/Paste text/Paste link read.
                className={clsx("chip gap-2 !pr-3.5 !pl-3", on && "chip-on")}
              >
                <FoodIcon name={icon} size={24} onFig={on} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <IngredientsEditor
        slots={draft.slots}
        onChange={(slots) => set("slots", slots)}
      />

      <div className="flex flex-col gap-6 pt-6">
        {kcal != null && (
          <span className="self-end text-sm leading-[18px] font-medium text-muted">
            ≈ {Math.round(kcal)} kcal
          </span>
        )}

        <label className="flex flex-col gap-2">
          <span className="eyebrow leading-4">Notes</span>
          <textarea
            value={draft.method ?? ""}
            onChange={(e) => set("method", e.target.value)}
            placeholder="Cook the protein, warm the veg, pile it on rice."
            rows={3}
            className="field-sizing-content min-h-[96px] w-full resize-none rounded-[18px] bg-card px-4 py-3 text-base leading-[23px] font-medium outline-none placeholder:text-faint focus:ring-[1.5px] focus:ring-ink"
          />
        </label>

        {error && <p className="text-sm font-semibold text-[#a33]">{error}</p>}

        <button
          onClick={save}
          disabled={pending}
          className={clsx("btn btn-primary w-full", mode === "edit" ? "hidden" : !sheet && "sm:hidden")}
        >
          {pending && <Loader2 size={14} className="animate-spin" />}
          {sheet ? "Put it on my wheel" : "Save"}
        </button>

        {mode === "edit" &&
          recipeId &&
          (confirmingDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-sm leading-[18px] font-semibold text-warn">Delete this recipe?</span>
              <button
                onClick={() => startTransition(() => void deleteRecipe(recipeId))}
                disabled={pending}
                className="rounded-btn-sm bg-warn px-3.5 py-1.5 text-[13px] font-semibold text-white disabled:opacity-60"
              >
                Yes, delete
              </button>
              <button
                onClick={() => setConfirmingDelete(false)}
                disabled={pending}
                className="rounded-btn-sm bg-stone px-3.5 py-1.5 text-[13px] font-semibold"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmingDelete(true)}
              disabled={pending}
              className="self-start text-sm leading-[18px] font-semibold text-warn underline decoration-1 [text-underline-position:from-font]"
            >
              Delete recipe
            </button>
          ))}
      </div>
    </div>
  );
}

/**
 * One option: its amount as a small chip at the front ("¾ cup"), tapped to
 * type a new one, then the food — tap to pick it or unpick it, hold (or
 * double-click) to retype the whole line.
 */
function OptionPill({
  line,
  selected,
  editingAmount,
  onEditAmount,
  onAmountDone,
  onTap,
  onRetype,
}: {
  line: string;
  selected: boolean;
  editingAmount: boolean;
  onEditAmount: () => void;
  onAmountDone: (amount: string) => void;
  onTap: () => void;
  onRetype: () => void;
}) {
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current);
    hold.current = null;
  };
  const { amount, rest } = splitAmount(line);
  const food = rest || parseIngredientLine(line).name || line;
  const chip = "rounded-lg px-[9px] py-[3px] text-[13px] leading-[18px] font-semibold";

  return (
    <div
      className={clsx(
        "flex max-w-full items-center gap-1.5 rounded-btn border-[1.5px] py-[4px] pr-3.5 pl-[4px] text-[15px] leading-[18px]",
        selected ? "border-fig bg-fig text-white" : "border-rule bg-white",
      )}
    >
      {editingAmount ? (
        <AmountChipInput initial={amount} food={food} onDone={onAmountDone} />
      ) : (
        <button
          onClick={onEditAmount}
          aria-label={amount ? `Amount of ${food}: ${amount}. Change it` : `Add an amount for ${food}`}
          className={clsx(
            chip,
            "shrink-0",
            amount
              ? selected
                ? "bg-white/16 text-white"
                : "bg-stone text-secondary"
              : clsx(
                  "border-[1.5px] border-dashed px-2 py-[1.5px]",
                  selected ? "border-white/40 text-white/70" : "border-strong text-muted",
                ),
          )}
        >
          {amount || "+ amount"}
        </button>
      )}
      <button
        onPointerDown={() => {
          held.current = false;
          cancelHold();
          hold.current = setTimeout(() => {
            held.current = true;
            onRetype();
          }, 450);
        }}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => !held.current && onTap()}
        onDoubleClick={onRetype}
        title={`${line} — hold to retype`}
        aria-pressed={selected}
        className={clsx(
          "min-w-0 truncate select-none [-webkit-touch-callout:none]",
          selected ? "font-semibold" : "font-medium",
        )}
      >
        {food}
      </button>
    </div>
  );
}

function AmountChipInput({
  initial,
  food,
  onDone,
}: {
  initial: string;
  food: string;
  onDone: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => onDone(value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onDone(initial);
      }}
      aria-label={`Amount of ${food}`}
      placeholder="100 g"
      size={Math.max(5, value.length + 1)}
      className="shrink-0 rounded-btn-sm bg-white px-[9px] py-[3px] text-[13px] leading-[18px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-faint"
    />
  );
}

/** The food alone, for labels: "120 g chicken thigh" → "chicken thigh". */
const foodOf = (line: string) => parseIngredientLine(line).name || line.trim();

/**
 * The ingredients. A plain one is a row: its amount as a chip, then the food —
 * tap it to retype, clear it to remove it — and Swap, to add something that
 * could go in its place. One with swaps becomes a row of pills: tap a pill to put it in or take it out (any number, or none), hold it
 * to retype, and the dashed + adds another swap. Take the swaps away and it's
 * a row again.
 */
function IngredientsEditor({
  slots,
  onChange,
}: {
  slots: DraftSlot[];
  onChange: (slots: DraftSlot[]) => void;
}) {
  // What's being typed into: "s:i" for a line that's there, "s:new" for a
  // new swap on ingredient s.
  const [typing, setTyping] = useState<string | null>(null);
  const [amountFor, setAmountFor] = useState<string | null>(null);
  // The always-there field at the bottom, for the next ingredient.
  const [newLine, setNewLine] = useState("");

  const setSlot = (s: number, next: DraftSlot | null) =>
    onChange(
      next
        ? slots.map((slot, j) => (j === s ? next : slot))
        : slots.filter((_, j) => j !== s),
    );

  /** A line typed into the field at the bottom becomes a new ingredient. */
  const addIngredient = (value: string) => {
    const line = value.trim();
    if (line) onChange([...slots, { name: "", options: [{ line, selected: true }] }]);
  };

  const commit = (value: string) => {
    const line = value.trim();
    const key = typing;
    setTyping(null);
    if (!key) return;
    const [sPart, iPart] = key.split(":");
    const s = Number(sPart);
    const slot = slots[s];
    if (!slot) return;

    if (iPart === "new") {
      if (!line) return;
      // A swap starts out not chosen: it's there for when you want it.
      setSlot(s, { ...slot, options: [...slot.options, { line, selected: false }] });
      return;
    }

    const i = Number(iPart);
    const old = slot.options[i];
    if (!old) return;
    if (line) {
      setSlot(s, {
        ...slot,
        options: slot.options.map((o, k) => (k === i ? { ...o, line } : o)),
      });
      return;
    }
    // Cleared: the line goes. Down to one, it's a plain ingredient again —
    // and in the recipe.
    const options = slot.options.filter((_, k) => k !== i);
    if (!options.length) return setSlot(s, null);
    setSlot(s, {
      ...slot,
      options: options.length === 1 ? [{ ...options[0], selected: true }] : options,
    });
  };

  const setAmount = (s: number, i: number, amount: string) => {
    setAmountFor(null);
    const slot = slots[s];
    const option = slot?.options[i];
    if (!option) return;
    const { amount: before, rest } = splitAmount(option.line);
    if (amount.trim() === before) return;
    setSlot(s, {
      ...slot,
      options: slot.options.map((o, k) => (k === i ? { ...o, line: joinAmount(amount, rest) } : o)),
    });
  };

  const toggle = (s: number, i: number) => {
    const slot = slots[s];
    setSlot(s, {
      ...slot,
      options: slot.options.map((o, k) => (k === i ? { ...o, selected: !o.selected } : o)),
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="eyebrow leading-4">Ingredients</span>
      <div className="flex flex-col rounded-[18px] bg-card px-3.5 py-1.5">
      {slots.map((slot, s) => {
        if (!slot.options.length) return null;

        if (slot.options.length > 1) {
          return (
            <div key={s} className="border-b border-rule py-3">
              <div className="flex flex-wrap gap-2">
                {slot.options.map((option, i) =>
                  typing === `${s}:${i}` ? (
                    <PillInput key={i} initial={option.line} onDone={commit} />
                  ) : (
                    <OptionPill
                      key={i}
                      line={option.line}
                      selected={option.selected}
                      editingAmount={amountFor === `${s}:${i}`}
                      onEditAmount={() => setAmountFor(`${s}:${i}`)}
                      onAmountDone={(amount) => setAmount(s, i, amount)}
                      onRetype={() => setTyping(`${s}:${i}`)}
                      onTap={() => toggle(s, i)}
                    />
                  ),
                )}
                {typing === `${s}:new` ? (
                  <PillInput initial="" onDone={commit} />
                ) : (
                  <button
                    onClick={() => setTyping(`${s}:new`)}
                    aria-label={`Add another swap for ${foodOf(slot.options[0].line)}`}
                    className={clsx(PILL, "border-dashed border-strong px-[13px] font-semibold text-faint")}
                  >
                    +
                  </button>
                )}
              </div>
            </div>
          );
        }

        const [option] = slot.options;
        const { amount, rest } = splitAmount(option.line);
        const food = rest || parseIngredientLine(option.line).name || option.line;
        return (
          <div key={s} className="flex flex-col gap-2 border-b border-rule py-2.5">
            {typing === `${s}:0` ? (
              <PillInput initial={option.line} onDone={commit} />
            ) : (
              <div className="flex items-center gap-2.5 text-[15px] leading-[18px]">
                {amountFor === `${s}:0` ? (
                  <AmountChipInput
                    initial={amount}
                    food={food}
                    onDone={(value) => setAmount(s, 0, value)}
                  />
                ) : (
                  <button
                    onClick={() => setAmountFor(`${s}:0`)}
                    aria-label={amount ? `Amount of ${food}: ${amount}. Change it` : `Add an amount for ${food}`}
                    className={clsx(
                      // Feedback r9: a pill either way, so an amount reads as something you can type.
                      "shrink-0 rounded-lg bg-white px-2.5 py-1 text-[13px] leading-[18px] text-secondary",
                      amount ? "font-semibold" : "font-medium",
                    )}
                  >
                    {amount || "+ amount"}
                  </button>
                )}
                <button
                  onClick={() => setTyping(`${s}:0`)}
                  title={option.line}
                  className={clsx(
                    "min-w-0 flex-1 truncate text-left font-semibold",
                    !option.selected && "text-faint line-through",
                  )}
                >
                  {food}
                </button>
                {typing !== `${s}:new` && (
                  <button
                    onClick={() => setTyping(`${s}:new`)}
                    aria-label={`Add a swap for ${food}`}
                    className="shrink-0 px-[13px] py-[3px] text-[15px] leading-[18px] font-semibold text-faint"
                  >
                    +
                  </button>
                )}
              </div>
            )}
            {typing === `${s}:new` && (
              <PillInput initial="" placeholder={`Instead of ${food}…`} onDone={commit} />
            )}
          </div>
        );
      })}
      <div className="flex items-center gap-1.5 py-2">
        <Plus size={14} strokeWidth={2.8} className="hidden shrink-0 text-faint sm:block" />
        <input
          value={newLine}
          onChange={(e) => setNewLine(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            addIngredient(newLine);
            setNewLine("");
          }}
          aria-label="Add ingredient"
          placeholder={ADD_INGREDIENT}
          className="w-full bg-transparent text-[15px] leading-[18px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-faint"
        />
      </div>
      </div>
    </div>
  );
}

/**
 * Typing a swap in or retyping one: plain inline text, not yet the pill it
 * becomes the moment it's done — a pill shape mid-edit reads as something
 * already committed, when it's still just being written.
 */
function PillInput({
  initial,
  placeholder = "120 g salmon",
  onDone,
}: {
  initial: string;
  placeholder?: string;
  onDone: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => onDone(value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onDone(initial);
      }}
      placeholder={placeholder}
      className="w-44 bg-transparent py-[7px] text-[15px] leading-[18px] font-medium text-ink outline-none placeholder:text-faint"
    />
  );
}
