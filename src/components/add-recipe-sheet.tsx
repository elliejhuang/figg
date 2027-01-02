"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Camera, ChevronLeft, X } from "lucide-react";
import { clsx } from "clsx";
import { createFlick } from "@/lib/flick";
import type { ImportedRecipe } from "@/lib/import-recipe";
import type { MealPeriod } from "@/lib/meal-periods";
import type { LearnedFoods } from "@/lib/nutrition";
import type { PlateName } from "@/lib/plates";
import { readPhoto, tidyScan, toDraft } from "@/lib/read-recipe";
import { pastedImage, scanText } from "@/lib/scan-text";
import { FIG_COLOR } from "@/lib/app-icon";
import { AddWayFace, addWayClass } from "./add-way";
import { useFocusTrap } from "./deck/use-focus-trap";
import { FigBody } from "./fig";
import { Plate } from "./plate";
import { EMPTY_DRAFT, RecipeEditor, type EditorDraft } from "./recipe-editor";

type Step = "ways" | "link" | "text" | "reading" | "recipe";
/** A way in as a small tile, its icon over its name, so typing one in leads. */
const TILE = "flex-col justify-start gap-2! px-2! py-3 text-center! text-[14px]!";
const isLink = (text: string) => /^(https?:\/\/)?[^\s/]+\.[^\s]{2,}$/i.test(text.trim());

/** Figg, blinking now and then while it reads. */
const Reading = () => (
  <svg aria-hidden viewBox="0 0 100 100" className="mx-auto size-28">
    <FigBody />
    {[39, 61].map((x) => (
      <g key={x} className="reading-eye">
        <circle cx={x} cy="64" r="9" fill="#fff" />
        <circle cx={x} cy="67.5" r="5" fill={FIG_COLOR.pupil} />
      </g>
    ))}
  </svg>
);

/**
 * Adding a recipe without leaving the wheel: its photo and name, or a way to bring one in, the reading, the recipe to look
 * over, then onto the wheel (Ellie, Dec 31: "the sheet is good"). By hand comes first, "because that's probably the most
 * common" (Jan 1). It's as tall as what's in it, and rises with the page as a long recipe is scrolled.
 */
export function AddRecipeSheet({ meal, uploadsEnabled, learnedFoods, plate, onClose, onSaved }: {
  /** The one the wheel is on, picked to start with. */
  meal: MealPeriod;
  uploadsEnabled: boolean;
  learnedFoods: LearnedFoods;
  plate: PlateName;
  onClose(): void;
  onSaved(id: number, meals: string[]): void;
}) {
  const [step, setStep] = useState<Step>("ways");
  const [name, setName] = useState("");
  const [nameless, setNameless] = useState(false);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [link, setLink] = useState("");
  const [words, setWords] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [read, setRead] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const start = useRef<{ y: number; flick: ReturnType<typeof createFlick> } | null>(null);
  const dirty = useRef(false);
  /** Goes up when reading starts or is cancelled, so an answer that's no longer wanted is dropped. */
  const turn = useRef(0);
  const [cameFrom, setCameFrom] = useState<Step>("ways");
  const title = useId();
  useFocusTrap(panel);
  useEffect(() => () => void turn.current++, []);
  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo]);
  // Each step starts at its top, and with the focus in it: what was tapped to get here has gone.
  useEffect(() => {
    panel.current?.parentElement?.parentElement?.scrollTo(0, 0);
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });
  }, [step]);

  const close = () => {
    const started = !!photo || !!name.trim() || (step === "recipe" && (read || dirty.current));
    if (started && !confirm("Discard this recipe?")) return setDragY(null);
    setDragY(null);
    setLeaving(true);
  };
  // Once it has slid away. The timer is for when there's no slide to end.
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onClose, 260);
    return () => clearTimeout(t);
  }, [leaving, onClose]);

  const show = (d: EditorDraft, wasRead: boolean) => {
    dirty.current = false;
    setRead(wasRead);
    // A name or photo she put in before reading one in is hers, so it stays.
    setDraft({ ...d, title: name.trim() || d.title, mealPeriods: d.mealPeriods?.length ? d.mealPeriods : [meal] });
    setStep("recipe");
  };

  /** Reads it, and comes back to `from` with what went wrong if it can't. */
  const reading = async (from: Step, work: (current: () => boolean) => Promise<ImportedRecipe>) => {
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    setError(null);
    setCameFrom(from);
    setStep("reading");
    try {
      const recipe = await work(current);
      if (current()) show(toDraft(recipe), true);
    } catch (e) {
      if (!current()) return;
      setError(e instanceof Told ? e.message : "That didn’t go through. Check your connection and try again.");
      // Instagram won't show a post to anyone signed out, so its words have to be pasted.
      setStep(e instanceof Told && e.caption ? "text" : from);
    }
  };
  const ask = async (payload: { url: string } | { text: string }) => {
    const response = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok) throw new Told(data.error ?? "Couldn’t read that.", !!data.needsCaption);
    return data.recipe as ImportedRecipe;
  };
  const readLink = (url: string) =>
    reading("link", () => ask({ url }));
  const readText = (text: string) => reading("text", () => ask({ text }));
  const scan = useCallback((image: File) => {
    void reading("ways", async (current) => {
      const there = await readPhoto(image);
      if (there.recipe) return there.recipe;
      if (!there.fallback) throw new Told(there.error);
      // Claude can't be reached, so the phone reads the words itself.
      const found = tidyScan(await scanText(image, () => {}));
      if (found.length < 12) throw new Told("Couldn’t make out any text in that photo. Try one that’s flat, well lit and taken straight on.");
      if (current()) setWords(found);
      return ask({ text: found });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reading` uses only these
  }, [name]);

  const next = () => {
    if (name.trim()) return show(EMPTY_DRAFT, false);
    setNameless(true);
    nameField.current?.focus();
  };

  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => "");
    if (!text.trim()) return field.current?.focus();
    if (isLink(text)) {
      setLink(text.trim());
      return void readLink(text.trim());
    }
    setWords(text);
    setStep("text");
  };

  const grab = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest("button")) return;
      start.current = { y: e.clientY, flick: createFlick() };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!start.current) return;
      start.current.flick.add(e.clientY, performance.now());
      setDragY(Math.max(0, e.clientY - start.current.y));
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dy = e.clientY - s.y;
      if (dy > 110 || (s.flick.speed(performance.now()) > 0.6 && dy > 30)) close();
      else setDragY(null);
    },
    onPointerCancel: () => {
      start.current = null;
      setDragY(null);
    },
  };

  const problem = error && <p role="alert" className="mt-3 text-[14px] leading-5 text-warn">{error}</p>;
  const head = (words: string, back?: () => void): ReactNode => (
    <div className="mb-3 flex min-h-11 items-center gap-3">
      {back && (
        <button type="button" onClick={back} aria-label="Back" className="icon-btn">
          <ChevronLeft size={20} strokeWidth={1.75} />
        </button>
      )}
      <h2 id={title} className="min-w-0 flex-1 text-[20px] leading-7 font-medium">{words}</h2>
      <button type="button" onClick={close} aria-label="Close" className="icon-btn">
        <X size={20} strokeWidth={1.75} />
      </button>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-40 overflow-y-auto overscroll-contain"
      onKeyDown={(e) => {
        // "You already have this one" opens over it, and has its own Escape.
        if (e.key !== "Escape" || !panel.current?.contains(e.target as Node)) return;
        e.stopPropagation();
        close();
      }}
      onPaste={(e) => {
        const image = step === "ways" && pastedImage(e);
        if (!image) return;
        e.preventDefault();
        scan(image);
      }}
    >
      <div aria-hidden className={clsx("fade-in fixed inset-0 bg-white/60 backdrop-blur-sm transition-opacity duration-200", leaving && "opacity-0")} />
      {/* Tapping beside the sheet closes it. */}
      <div className={clsx("relative flex min-h-full flex-col justify-end", step === "recipe" ? "pt-28" : "pt-12")} onClick={(e) => e.target === e.currentTarget && close()}>
        <div
          ref={panel}
          data-add-sheet={step}
          role="dialog"
          aria-modal="true"
          aria-labelledby={step === "reading" || step === "recipe" ? undefined : title}
          aria-label={step === "reading" ? "Reading your recipe" : step === "recipe" ? "Your recipe" : undefined}
          tabIndex={-1}
          className={clsx(
            "sheet-up relative mx-auto w-full max-w-md rounded-t-[28px] bg-white px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-ink shadow-[0_-8px_32px_rgba(0,0,0,0.08)] outline-none",
            dragY === null && "transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)]",
            leaving && "translate-y-full motion-reduce:translate-y-0 motion-reduce:opacity-0",
          )}
          style={dragY !== null ? { transform: `translateY(${dragY}px)` } : undefined}
        >
          <div className="-mx-5 touch-none px-5 pt-2.5 pb-3" {...grab}>
            <div aria-hidden className="mx-auto h-1 w-9 rounded-full bg-black/15" />
          </div>

          {step === "ways" && (
            <>
              {head("Add a recipe")}
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  next();
                }}
              >
                {uploadsEnabled && (
                  <div className="mb-5 flex justify-center">
                    {/* Placing and zooming it comes with the rest of the recipe, so this stays two questions. */}
                    <button type="button" aria-label={photo ? "Change photo" : "Add photo"} onClick={() => photoInput.current?.click()} className="relative size-40 rounded-full transition-transform active:scale-[0.98]">
                      <Plate name={plate}>
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element -- it's only on this phone
                          <img src={photo.url} alt="" className="size-full object-cover" />
                        ) : (
                          <span className="flex flex-col items-center gap-1.5 text-[15px] leading-5 font-medium text-fig">
                            <Camera aria-hidden size={28} strokeWidth={1.75} />
                            Add photo
                          </span>
                        )}
                      </Plate>
                      {photo && (
                        <span aria-hidden className="absolute right-1 bottom-1 flex size-9 items-center justify-center rounded-full bg-white text-fig shadow-[0_1px_6px_rgba(0,0,0,0.16)]">
                          <Camera size={18} strokeWidth={1.75} />
                        </span>
                      )}
                    </button>
                    <input
                      ref={photoInput}
                      type="file"
                      accept="image/*"
                      aria-label="Photo of the meal"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        setPhoto({ file, url: URL.createObjectURL(file) });
                      }}
                    />
                  </div>
                )}
                <input
                  ref={nameField}
                  aria-label="Recipe name"
                  aria-invalid={nameless}
                  aria-describedby={nameless ? `${title}-name` : undefined}
                  type="text"
                  autoComplete="off"
                  enterKeyHint="next"
                  placeholder="Recipe name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameless(false);
                  }}
                  className="block h-13 w-full rounded-btn border-0 bg-card px-4 text-[16px] leading-6 placeholder:text-secondary focus:outline-2 focus:outline-ink"
                />
                {nameless && <p id={`${title}-name`} role="alert" className="mt-2 text-[14px] leading-5 text-warn">Give it a name first</p>}
                <button type="submit" className="btn btn-primary mt-3 w-full">Next</button>
              </form>
              <p id={`${title}-ways`} className="eyebrow mt-6 mb-2 leading-4">Or bring one in</p>
              <div role="group" aria-labelledby={`${title}-ways`} className="grid grid-cols-3 gap-2">
                <button type="button" data-add-way="link" onClick={() => { setError(null); setStep("link"); }} className={addWayClass(TILE)}>
                  <AddWayFace way="link" />
                </button>
                <label data-add-way="photo" className={clsx(addWayClass(TILE), "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink")}>
                  {/* Not "photo", which here is the meal's own. */}
                  <AddWayFace way="photo">Scan a screenshot</AddWayFace>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) scan(file);
                    }}
                  />
                </label>
                <button type="button" data-add-way="text" onClick={() => { setError(null); setStep("text"); }} className={addWayClass(TILE)}>
                  <AddWayFace way="text" />
                </button>
              </div>
              {problem}
            </>
          )}

          {step === "link" && (
            <>
              {head("Paste a link", () => { setError(null); setStep("ways"); })}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (link.trim()) void readLink(link);
                  else void paste();
                }}
                className="flex items-center gap-2 rounded-btn bg-card p-2 pl-4 focus-within:outline-2 focus-within:outline-ink"
              >
                <input
                  ref={field}
                  autoFocus
                  aria-label="Recipe link"
                  aria-invalid={!!error}
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="off"
                  placeholder="example.com/recipe"
                  value={link}
                  onChange={(e) => {
                    setLink(e.target.value);
                    setError(null);
                  }}
                  className="h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] leading-6 placeholder:text-secondary focus:outline-none"
                />
                <button type="submit" className="btn btn-primary shrink-0 px-4!">{link.trim() ? "Read it" : "Paste"}</button>
              </form>
              {problem}
            </>
          )}

          {step === "text" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (words.trim()) void readText(words);
              }}
            >
              {head("Paste text", () => { setError(null); setStep("ways"); })}
              <textarea
                aria-label="Recipe text"
                autoFocus
                rows={7}
                placeholder="Ingredients and steps, however they’re written"
                value={words}
                onChange={(e) => {
                  setWords(e.target.value);
                  setError(null);
                }}
                className="block max-h-[40dvh] w-full resize-none rounded-btn border-0 bg-card px-4 py-3 text-[16px] leading-6 placeholder:text-secondary focus:outline-2 focus:outline-ink"
              />
              {problem}
              <button type="submit" disabled={!words.trim()} className="btn btn-primary mt-4 w-full">Read it</button>
            </form>
          )}

          {step === "reading" && (
            <div className="pt-8 text-center">
              <Reading />
              <div role="status">
                <p className="mt-6 text-[20px] leading-7 font-medium">Reading your recipe</p>
                <p className="mt-1 text-[14px] leading-5 text-secondary">This takes a few seconds</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  turn.current++;
                  setStep(cameFrom);
                }}
                className="btn mt-10 w-full"
              >
                Cancel
              </button>
            </div>
          )}

          {step === "recipe" && (
            <button type="button" onClick={close} aria-label="Close" className="icon-btn absolute! top-4 right-5 z-10">
              <X size={20} strokeWidth={1.75} />
            </button>
          )}
          {step === "recipe" && draft && (
            <RecipeEditor
              sheet
              mode={read ? "import" : "new"}
              initial={draft}
              initialPhoto={photo ?? undefined}
              uploadsEnabled={uploadsEnabled}
              learnedFoods={learnedFoods}
              plate={plate}
              onDirty={(d) => void (dirty.current = d)}
              onClose={close}
              onSaved={onSaved}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Something that went wrong and says why, in words for her. */
class Told extends Error {
  constructor(message: string, readonly caption = false) {
    super(message);
  }
}
