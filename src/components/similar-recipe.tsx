"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import type { Similar } from "@/lib/plan/types";
import { plateFor } from "@/lib/plates";
import { useFocusTrap } from "./deck/use-focus-trap";
import { FigPhoto } from "./fig";
import { Plate } from "./plate";
import { RecipeImage } from "./recipe-image";

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

/**
 * Ellie, Jan 1: "when you add a new thing, it should ask if you want to merge it with a different recipe, if it's like somewhat
 * similar, and then if you don't, then you can just skip it". Shown as it's added, and says what merging does.
 */
export function SimilarRecipe({ similar: { saved, swaps, sides }, name, photo, busy, onMerge, onSkip, onClose }: { similar: Similar; name: string; /** The new one's photo, when it has one. */ photo: string | null; busy: boolean; onMerge(): void; onSkip(): void; onClose(): void }) {
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useFocusTrap(panel);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  const does = [
    ...(sides.length ? [["Side", list(sides)]] : []),
    ...swaps.map((s) => ["Swap", `${s.line} for ${s.out}`]),
    ...(photo ? [["Photo", "kept with it"]] : []),
  ];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={(e) => !busy && !panel.current?.contains(e.target as Node) && onClose()}>
      <div aria-hidden className="fade-in absolute inset-0 bg-black/25" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onKeyDown={(e) => e.key === "Escape" && !busy && onClose()}
        className="sheet-up relative w-full max-w-xl rounded-t-[28px] bg-white px-5 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-ink outline-none"
      >
        <h2 id={id} className="text-[20px] leading-7 font-medium">Merge with one you have?</h2>
        <p className="mt-1 text-[15px] leading-5 text-secondary [overflow-wrap:anywhere]">{name} looks a lot like this recipe.</p>
        <div className="mt-5 flex items-center gap-4">
          <div className="meal-photo relative isolate flex size-[88px] shrink-0 items-center justify-center overflow-hidden">
            <Plate name={plateFor(saved)}>{saved.photoUrl ? <RecipeImage src={saved.photoUrl} sizes="104px" eager crop={saved.crop} /> : <FigPhoto />}</Plate>
          </div>
          <p className="line-clamp-3 min-w-0 text-[17px] leading-6 font-medium">{saved.title}</p>
        </div>
        {does.length > 0 && (
          <dl className="mt-5 flex flex-col gap-2 text-[15px] leading-5">
            {does.map(([what, which]) => (
              <div key={`${what} ${which}`} className="flex gap-3">
                <dt className="w-14 shrink-0 text-secondary">{what}</dt>
                <dd className="min-w-0 flex-1 [overflow-wrap:anywhere]">{which}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-5 mb-4 text-[13px] leading-5 text-secondary">The rest of your saved recipe stays the same.</p>
        <div className="flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={onMerge} className="btn btn-primary w-full">
            {busy && <Loader2 size={14} className="animate-spin" />}
            Merge
          </button>
          <button type="button" disabled={busy} onClick={onSkip} className="btn w-full">Keep separate</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
