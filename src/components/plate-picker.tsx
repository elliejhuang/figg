"use client";

import { useEffect, useRef } from "react";
import { Ban } from "lucide-react";
import { clsx } from "clsx";
import { PLATES, PLATE_LABEL, type PlateName } from "@/lib/plates";
import { Rim } from "./plate";

/** The nine plates, small, in a row that scrolls sideways. With `none`, no plate comes first and can be picked too. */
export function PlatePicker<T extends PlateName | null>({ value, none = false, onChange }: { value: T; none?: null extends T ? boolean : false; onChange(plate: T): void }) {
  const row = useRef<HTMLDivElement>(null);
  // Opens with the plate it's on in view. The row itself is scrolled, so what it's in stays where it is.
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, []);
  const plates = (none ? [null, ...PLATES] : PLATES) as T[];
  return (
    <div ref={row} role="radiogroup" aria-label="Plate" className="relative -mx-5 flex gap-3 self-stretch overflow-x-auto px-5 py-1.5 [scrollbar-width:none]">
      {plates.map((name) => (
        <button
          key={name ?? "none"}
          type="button"
          role="radio"
          aria-checked={name === value}
          aria-label={name ? PLATE_LABEL[name] : "No plate"}
          onClick={() => onChange(name)}
          className={clsx("relative flex size-14 shrink-0 items-center justify-center rounded-full", name === value ? "shadow-[0_0_0_2px_white,0_0_0_4px_var(--color-ink)]" : "shadow-[0_0_0_1px_var(--color-rule)]")}
        >
          {name ? <Rim name={name} /> : <Ban aria-hidden size={20} strokeWidth={1.75} className="text-secondary" />}
        </button>
      ))}
    </div>
  );
}
