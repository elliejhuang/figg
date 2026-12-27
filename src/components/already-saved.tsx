"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { SavedTwin } from "@/lib/plan/types";
import { plateFor } from "@/lib/plates";
import { useFocusTrap } from "./deck/use-focus-trap";
import { FigPhoto } from "./fig";
import { Plate } from "./plate";
import { RecipeImage } from "./recipe-image";

/** Ellie, Dec 26: "I want the old recipe card to show up and not like a new one." Shown before a recipe she already has is added again. */
export function AlreadySaved({ twin, onOpen, onAdd, onClose }: { twin: SavedTwin; onOpen(): void; onAdd(): void; onClose(): void }) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useFocusTrap(panel);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={(e) => !panel.current?.contains(e.target as Node) && onClose()}>
      <div aria-hidden className="fade-in absolute inset-0 bg-black/25" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="sheet-up relative w-full max-w-xl rounded-t-[28px] bg-white px-5 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-ink outline-none"
      >
        <h2 id={id} className="text-[20px] leading-7 font-medium">You already have this one</h2>
        <div className="mt-4 mb-6 flex items-center gap-4">
          <div className="meal-photo relative isolate flex size-[88px] shrink-0 items-center justify-center overflow-hidden">
            <Plate name={plateFor(twin)}>{twin.photoUrl ? <RecipeImage src={twin.photoUrl} sizes="104px" eager crop={twin.crop} /> : <FigPhoto />}</Plate>
          </div>
          <p className="line-clamp-3 min-w-0 text-[17px] leading-6 font-medium">{twin.title}</p>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={onOpen} className="btn btn-primary w-full">Open saved recipe</button>
          <button type="button" onClick={onAdd} className="btn w-full">Add as a new recipe</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
