"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, Star, X } from "lucide-react";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { RecipeSheet } from "@/components/recipe-sheet";
import { RecipeImage } from "@/components/recipe-image";
import { Plate } from "@/components/plate";
import { plateFor } from "@/lib/plates";
import { useFocusTrap } from "./use-focus-trap";
import { saidNotNow, sayNotNow } from "@/lib/plan/not-now";
import { WheelStep } from "./wheel-step";
import { PERIOD_COLOR, type CookedMeal } from "@/lib/plan/types";

export type CookedActions = {
  /** rating null = not rated. The note is the one the meal already has: a rating must not clear it. */
  rate(mealId: number, rating: number | null, note: string): Promise<void>;
  saveToWheel(mealId: number): Promise<void>;
  /** Uploads a photo of this meal to its recipe and returns its URL. `replace` makes it the one shown. Defaults to POST /api/photos. */
  uploadPhoto?(recipeId: number, file: File, replace: boolean, mealId: number): Promise<string>;
};

export async function uploadToRecipe(recipeId: number, file: File, replace: boolean, mealId: number): Promise<string> {
  const form = new FormData();
  form.set("recipeId", String(recipeId));
  form.set("mealId", String(mealId));
  if (replace) {
    form.set("cover", "1");
    form.set("resetCrop", "1"); // the old photo's circle means nothing on a new one
  }
  form.append("files", await shrinkPhoto(file));
  const res = await fetch("/api/photos", { method: "POST", body: form });
  const json = (await res.json().catch(() => null)) as { photos?: { url: string }[]; error?: string } | null;
  if (!res.ok || !json?.photos?.[0]) throw new Error(json?.error ?? "Upload failed.");
  return json.photos[0].url;
}

/**
 * After a meal is made: a photo, a 1 to 5 rating, and the recipe itself for any tweaks or notes (it has no note box of its own).
 * A light sheet over a light backdrop. Done saves what changed; for a dish she liked (4 or 5 stars) that isn't on the wheel yet, a second page then offers to add it, and adding it
 * opens the recipe for any tweaks (Ellie, Dec 26).
 */
export function CookedSheet({
  meal,
  actions,
  start = "rate",
  onClose,
}: {
  meal: CookedMeal;
  actions: CookedActions;
  /** "wheel" goes straight to adding it, for a meal from her history that wasn't added at the time. */
  start?: "rate" | "wheel";
  onClose(): void;
}) {
  // Ellie, Dec 30: "Old photo should show up if it's a repeat recipe maybe options to update photo".
  const [photo, setPhoto] = useState(meal.photoUrl ?? meal.imageUrl ?? null);
  // The crop was set on the old photo and means nothing on a new one.
  const [crop, setCrop] = useState(meal.crop ?? null);
  const [plate, setPlate] = useState(() => plateFor({ id: meal.recipeId, plate: meal.plate ?? null }));
  const [busy, setBusy] = useState<"photo" | "save" | null>(null);
  const [rating, setRating] = useState(meal.rating ?? 0);
  // The recipe, opened over the rating to change it. "seen" once it has been, so adding to the wheel doesn't ask again.
  const [tweaks, setTweaks] = useState<"open" | "seen" | null>(null);
  const [page, setPage] = useState<"rate" | "wheel" | "tweak">(start);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const saveRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && void saveRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useFocusTrap(panel);

  const rate = (n: number) => {
    pickStars(n);
    setTimeout(() => panel.current?.querySelector<HTMLElement>(`[role=radio][data-n="${n}"]`)?.focus(), 0);
  };

  async function pick(f: File | undefined) {
    if (!f) return;
    setError(null);
    setBusy("photo");
    try {
      setPhoto(await (actions.uploadPhoto ?? uploadToRecipe)(meal.recipeId, f, photo !== null, meal.mealId));
      setCrop(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t add that photo.");
    } finally {
      setBusy(null);
    }
  }

  // Stars are saved as they're tapped, one after another, so closing the app before Done doesn't lose them.
  const stars = useRef({ saved: meal.rating ?? 0, queue: Promise.resolve() });
  function pickStars(n: number) {
    setRating(n);
    stars.current.queue = stars.current.queue
      .then(() => actions.rate(meal.mealId, n > 0 ? n : null, meal.note ?? ""))
      // Done tries again, and says so if that fails too.
      .then(() => void (stars.current.saved = n), () => {});
  }

  const saving = useRef(false);
  async function save(done = false) {
    // Esc or a backdrop tap while Done is already saving would save twice.
    if (saving.current) return;
    saving.current = true;
    setError(null);
    setBusy("save");
    try {
      await stars.current.queue;
      if (rating !== stars.current.saved) {
        await actions.rate(meal.mealId, rating > 0 ? rating : null, meal.note ?? "");
      }
      if (done && rating >= 4 && !meal.inRotation && !saidNotNow(meal.recipeId)) {
        setBusy(null);
        setPage("wheel");
      } else onClose();
    } catch {
      saving.current = false;
      setError("Couldn’t save that. Try again.");
      setBusy(null);
    }
  }

  // Ellie, Dec 30: "You should be able to go back on that page to the previous page".
  const back = () => {
    saving.current = false;
    setPage("rate");
    panel.current?.focus({ preventScroll: true });
  };

  // Closing the sheet: from the first page that also saves, from the second there is nothing left to save.
  const leave = async () => {
    // The recipe open for tweaks closes itself, and calls onClose once it has slid away.
    if (tweaks === "open") return;
    if (page === "rate") return save();
    if (page === "wheel") onClose();
  };
  useEffect(() => {
    saveRef.current = leave;
  });

  const recipe = (tweaking: "rated" | "added", close: () => void) => (
    <RecipeSheet
      recipe={{ id: meal.recipeId, title: meal.title, imageUrl: photo, plate }}
      color={meal.period ? PERIOD_COLOR[meal.period] : "var(--color-card)"}
      tweaking={tweaking}
      onClose={close}
    />
  );
  if (page === "tweak") return recipe("added", onClose);

  return (
    <div data-cooked className="fixed inset-0 z-40">
      <div aria-hidden onClick={() => void leave()} className="fade-in absolute inset-0 bg-white/60 backdrop-blur-sm" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Cooked"
        tabIndex={-1}
        className="sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-full max-w-md overflow-y-auto rounded-t-[28px] border border-b-0 border-black/[0.06] bg-white px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_32px_rgba(0,0,0,0.08)] outline-none"
      >
        {page === "wheel" ? (
          <>
            <button type="button" onClick={onClose} aria-label="Close" className="icon-btn !absolute top-4 right-4 z-10">
              <X size={20} strokeWidth={1.75} />
            </button>
            <WheelStep
              recipeId={meal.recipeId}
              title={meal.title}
              look={{ src: photo, crop, plate }}
              onLook={(now) => {
                if (now.src !== undefined) setPhoto(now.src);
                if (now.crop !== undefined) setCrop(now.crop);
                setPlate(now.plate);
              }}
              upload={(f) => (actions.uploadPhoto ?? uploadToRecipe)(meal.recipeId, f, true, meal.mealId)}
              onBack={start === "rate" ? back : undefined}
              onAdd={() => actions.saveToWheel(meal.mealId)} onAdded={() => (tweaks ? onClose() : setPage("tweak"))}
              onClose={() => {
                sayNotNow(meal.recipeId);
                onClose();
              }}
            />
          </>
        ) : (
          <>
        <div className="-mt-0.5 flex min-h-11 items-center pr-12">
          <div className="min-w-0">
            <h2 className="text-[20px] leading-7 font-medium text-ink">How did it go?</h2>
            <p className="truncate text-[13px] leading-5 text-secondary">{meal.title}</p>
          </div>
          <button
            type="button"
            onClick={() => void save()}
            aria-label="Save and close"
            className="icon-btn !absolute right-5 top-4"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>

        {/* Ellie, Dec 26: "a little bit more circular just because everything is circular in this app". Dec 30: "It should have the plate around it too". */}
        <div className="mt-4 flex justify-center">
          <button type="button" onClick={() => file.current?.click()} disabled={busy === "photo"} className="group flex flex-col items-center gap-2 rounded-2xl px-3 text-[15px] leading-5 font-medium text-ink disabled:opacity-50">
            <span className="relative isolate size-32 overflow-hidden rounded-full text-fig group-hover:brightness-95">
              <Plate name={plate}>
                {photo ? (
                  <RecipeImage src={photo} sizes="96px" eager crop={crop ?? undefined} />
                ) : (
                  <Camera size={28} strokeWidth={1.75} />
                )}
              </Plate>
            </span>
            {busy === "photo" ? "Adding…" : photo ? "Change photo" : "Add photo"}
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        <div role="radiogroup" aria-label="Rating" className="mt-4 flex justify-between px-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              data-n={n}
              aria-checked={rating === n}
              aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
              tabIndex={n === (rating || 1) ? 0 : -1}
              onClick={() => pickStars(rating === n ? 0 : n)}
              onKeyDown={(e) => {
                const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                if (!d) return;
                e.preventDefault();
                rate(Math.min(5, Math.max(1, n + d)));
              }}
              className="inline-flex size-11 items-center justify-center rounded-full hover:bg-stone"
            >
              <Star
                size={24}
                strokeWidth={1.75}
                className={n <= rating ? "fill-fig text-fig" : "text-fig/50"}
              />
            </button>
          ))}
        </div>

        {/* Ellie, Dec 27: "I'd rather see the full recipe in context than add a private note". */}
        <button
          type="button"
          onClick={() => setTweaks("open")}
          className="mt-4 flex min-h-12 w-full items-center justify-between gap-3 rounded-btn bg-card px-4 text-left text-[15px] leading-5 font-medium text-ink hover:bg-pill focus-visible:outline-ink"
        >
          Any tweaks for next time?
          <ChevronRight aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-fig" />
        </button>

        {error && (
          <p role="alert" className="mt-3 text-[13px] leading-5 text-warn">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => void save(true)}
          disabled={busy !== null}
          className="mt-4 h-12 w-full rounded-btn bg-fig text-[15px] font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy === "save" ? "Saving…" : "Done"}
        </button>
          </>
        )}
      </div>
      {tweaks === "open" && recipe("rated", () => setTweaks("seen"))}
    </div>
  );
}
