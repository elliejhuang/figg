"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft } from "lucide-react";
import { clsx } from "clsx";
import { setPlate, type PhotoCrop } from "@/lib/actions";
import { loadRecipeForSheet } from "@/lib/recipe-sheet-actions";
import { plateFor, type PlateName } from "@/lib/plates";
import { FigPhoto } from "../fig";
import { CENTRE } from "../photo-crop";
import { Plate } from "../plate";
import { PlatePicker } from "../plate-picker";
import { PhotoSheet } from "../recipe-edit-sheets";
import { RecipeImage } from "../recipe-image";
import { FoodIcon, type FoodIconName } from "../food-icons";
import { primeWheelSound, wheelClick } from "@/lib/wheel-sound";
import { useReducedMotion } from "./use-reduced-motion";
import styles from "./wheel-step.module.css";

// The rest of the wheel. The first place, at the top, is left empty for the new dish.
const OTHERS: [FoodIconName, string][] = [
  ["breakfast", "bg-blush"], ["groceries", "bg-sage"], ["dinner", "bg-lilac"], ["lunch", "bg-blush"], ["snack", "bg-sage"], ["dessert", "bg-lilac"], ["fig", "bg-blush"],
];
const SPOT = 360 / (OTHERS.length + 1); // degrees between places
const LAND_MS = 420; // the dish reaches its place
const SPIN_MS = 1300; // then the wheel turns once
const REST_MS = 700; // a moment to see it there before the sheet closes

type Look = { src: string | null; crop: PhotoCrop | null; plate: PlateName };

/**
 * The page after a good rating: the dish waits in the middle of the wheel, and adding it drops it in and spins.
 * Ellie, Dec 30: "should be able to choose plate & adjust photo when adding to wheel". Both save as they're changed.
 */
export function WheelStep({ recipeId, title, look, onLook, upload, onBack, onAdd, onAdded, onClose }: { recipeId: number; title: string; /** What to show until the recipe's own photo and plate are read. */ look: Look; /** The plate, and the photo when that changed too. */ onLook(now: Partial<Look> & { plate: PlateName }): void; upload(file: File): Promise<string>; /** Back to the rating, when it came from there. */ onBack?(): void; onAdd(): Promise<void>; /** Once it has been seen landing on the wheel. */ onAdded(): void; onClose(): void }) {
  const [state, setState] = useState<"ask" | "saving" | "added">("ask");
  const [failed, setFailed] = useState<string | null>(null);
  const [now, setNow] = useState(look);
  // The photo that can be adjusted is the recipe's main one, which isn't always the one of this meal. Null until it's read.
  const [own, setOwn] = useState<{ src: string | null; crop: PhotoCrop; uploads: boolean } | null>(null);
  // The box the photo sheet opens over, while it's open.
  const [over, setOver] = useState<Element | null>(null);
  const plated = useRef(false);
  const still = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const added = state === "added";

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    let live = true;
    loadRecipeForSheet(recipeId).then((d) => {
      if (!live || !d) return;
      const { recipe: r } = d;
      const src = (r.photos.find((p) => p.isCover) ?? r.photos[0])?.url ?? r.imageUrl;
      const crop = { x: r.photoFocusX, y: r.photoFocusY, zoom: r.photoZoom };
      setOwn({ src, crop, uploads: d.uploadsEnabled });
      setNow((was) => ({ ...(src ? { src, crop } : was), plate: plated.current ? was.plate : plateFor(r) }));
    }, () => {}); // It can still be added as it is.
    return () => {
      live = false;
    };
  }, [recipeId]);

  const pickPlate = (plate: PlateName) => {
    const was = now.plate;
    plated.current = true;
    setFailed(null);
    setNow((n) => ({ ...n, plate }));
    onLook({ plate });
    setPlate(recipeId, plate).catch(() => {
      setNow((n) => (n.plate === plate ? { ...n, plate: was } : n));
      onLook({ plate: was });
      setFailed("Couldn’t save that plate. Try again.");
    });
  };

  async function add() {
    if (state !== "ask") return;
    primeWheelSound();
    setFailed(null);
    setState("saving");
    try {
      await onAdd();
    } catch {
      setState("ask");
      setFailed("Couldn’t add it. Try again.");
      return;
    }
    setState("added");
    const later = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
    // One click per place that passes the top, slowing down as the wheel does.
    if (!still) OTHERS.forEach((_, i) => later(LAND_MS + SPIN_MS * (1 - Math.cbrt(1 - (i + 1) / (OTHERS.length + 1))), () => wheelClick()));
    later(still ? 1200 : LAND_MS + SPIN_MS + REST_MS, onAdded);
  }

  return (
    <div className="flex flex-col items-center text-center">
      {onBack && (
        <button type="button" onClick={onBack} disabled={state !== "ask"} aria-label="Back to the rating" className={clsx("icon-btn !absolute top-4 left-4 z-10 transition-opacity duration-200", added && "opacity-0")}>
          <ChevronLeft size={20} strokeWidth={1.75} />
        </button>
      )}
      <div aria-hidden data-wheel-art className={clsx("relative mt-2 size-64", styles.stage)}>
        <div className={clsx("absolute inset-0", added && styles.spin)} style={{ animationDuration: `${SPIN_MS}ms`, animationDelay: `${LAND_MS}ms` }}>
          <span className={clsx(styles.place, "rounded-full border-2 border-dashed border-strong transition-opacity duration-300", added && "opacity-0")} style={{ rotate: "0deg" }} />
          {OTHERS.map(([icon, color], i) => (
            <span key={i} className={styles.place} style={{ rotate: `${(i + 1) * SPOT}deg` }}>
              <span className={clsx("flex size-full items-center justify-center rounded-full text-fig", color, styles.pop)} style={{ rotate: `${-(i + 1) * SPOT}deg`, animationDelay: `${120 + i * 45}ms` }}>
                <FoodIcon name={icon} size={28} />
              </span>
            </span>
          ))}
          <span data-dish className={clsx("absolute flex items-center justify-center overflow-hidden rounded-full", styles.dish, added && styles.landed)} style={{ transitionDuration: `${LAND_MS}ms` }}>
            <Plate name={now.plate}>{now.src ? <RecipeImage src={now.src} sizes="96px" eager crop={now.crop ?? undefined} /> : <FigPhoto />}</Plate>
          </span>
        </div>
      </div>

      <h2 ref={heading} tabIndex={-1} className="mt-5 text-[22px] leading-7 font-medium text-balance text-ink outline-none" aria-live="polite">
        {added ? "It’s on your wheel" : "Add it to your wheel?"}
      </h2>
      <p className="mt-1 line-clamp-2 min-h-10 max-w-72 text-[15px] leading-5 text-secondary [overflow-wrap:anywhere]">{added ? title : `${title} could come up next time you spin.`}</p>
      
      <div className={clsx("mt-3 flex w-full flex-col items-center transition-opacity duration-200", added && "opacity-0")} inert={state !== "ask"}>
        <PlatePicker<PlateName> value={now.plate} onChange={pickPlate} />
        <button type="button" disabled={!own || (!own.src && !own.uploads)} onClick={(e) => setOver(e.currentTarget.closest("[data-cooked]"))} className="h-11 rounded-btn px-4 text-[15px] leading-5 font-medium text-fig hover:text-ink focus-visible:outline-ink disabled:opacity-50">
          {own && !own.src ? "Add photo" : "Adjust photo"}
        </button>
      </div>
      {failed && <p role="alert" className="mt-1 text-[13px] leading-5 text-warn">{failed}</p>}

      <div className={clsx("mt-2 flex w-full flex-col gap-1 transition-opacity duration-200", added && "opacity-0")} inert={added}>
        <button type="button" onClick={() => void add()} disabled={state !== "ask"} className="h-14 w-full rounded-btn bg-blush text-[17px] font-semibold text-ink hover:bg-blush-deep">
          {state === "saving" ? "Adding…" : "Add to wheel"}
        </button>
        <button type="button" onClick={onClose} disabled={state !== "ask"} className="h-11 w-full rounded-btn text-[15px] font-medium text-secondary hover:text-ink">
          Not now
        </button>
      </div>
      {over && own && createPortal(
        <PhotoSheet
          recipeId={recipeId}
          src={own.src}
          crop={own.crop ?? CENTRE}
          plate={now.plate}
          uploads={own.uploads}
          upload={upload}
          onSaved={(saved) => {
            plated.current = true;
            setOwn({ ...own, src: saved.src, crop: saved.crop });
            setNow((n) => ({ ...(saved.src ? saved : n), plate: saved.plate }));
            onLook(saved.src ? saved : { plate: saved.plate });
          }}
          onClose={() => setOver(null)}
        />,
        over,
      )}
    </div>
  );
}
