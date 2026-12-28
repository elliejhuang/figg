"use client";

import { useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { FIG_KEY, PLATE_KEY } from "@/lib/plan/checkin";
import { FIG_PARTS, figColors, pageColor, readFig, type FigPart, type PageColor, type ProfileFig } from "@/lib/profile-fig";
import { isPlate, type PlateName } from "@/lib/plates";
import { FigFace } from "./fig";
import { Plate } from "./plate";
import { PlatePicker } from "./plate-picker";
import { fieldTitle } from "./week-checkin/styles";

/* The plate and the fig, kept on this device. */
const watching = new Set<() => void>();
const watch = (changed: () => void) => {
  watching.add(changed);
  return () => void watching.delete(changed);
};
const readPlate = (): PlateName | null => {
  try {
    const saved = window.localStorage.getItem(PLATE_KEY);
    return isPlate(saved) ? saved : null;
  } catch {
    return null;
  }
};
const usePlate = () => useSyncExternalStore(watch, readPlate, () => null);

const readFigText = () => {
  try {
    return window.localStorage.getItem(FIG_KEY);
  } catch {
    return null;
  }
};
const useFig = () => readFig(useSyncExternalStore(watch, readFigText, () => null));
/** False on the server and as the page wakes up, when what's kept on this device can't be read yet. */
const useKnown = () => useSyncExternalStore(watch, () => true, () => false);

/** Saves the fig. A page colour the same as the fig's background is one that matches it, so the two then move together. */
function useKeepFig(onError: (message: string) => void) {
  return (next: ProfileFig) => {
    try {
      window.localStorage.setItem(FIG_KEY, JSON.stringify({ ...next, page: next.page === next.background ? null : next.page }));
      onError("");
    } catch {
      onError("There isn't room on this device to keep that.");
    }
    watching.forEach((changed) => changed());
  };
}

const ring = (on: boolean) => (on ? "shadow-[0_0_0_2px_white,0_0_0_4px_var(--color-ink)]" : "shadow-[0_0_0_1px_var(--color-rule)]");
const row = "-mx-5 flex gap-3 overflow-x-auto px-5 py-1.5 [scrollbar-width:none]";
const named = (name: string) => name[0].toUpperCase() + name.slice(1);

const PARTS: [FigPart, string][] = [["skin", "Skin"], ["inside", "Inside"], ["background", "Background"]];

/** Ellie, Dec 28: "I like this idea that u customize a figg as ur pfp instead of a real photo". */
export function ProfileFigPicker({ onError }: { onError(message: string): void }) {
  const fig = useFig();
  const keep = useKeepFig(onError);
  return PARTS.map(([part, label], i) => (
    <div key={part} className={clsx(i > 0 && "mt-2")}>
      <p aria-hidden className="text-[13px] leading-5 text-secondary">{label}</p>
      <div role="radiogroup" aria-label={label} className={row}>
        {Object.entries(FIG_PARTS[part]).map(([name, color]) => {
          const wearing = { ...fig, [part]: name } as ProfileFig;
          return (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={fig[part] === name}
              aria-label={named(name)}
              onClick={() => keep(wearing)}
              className={clsx("shrink-0 overflow-hidden rounded-full", part === "skin" ? "size-14" : "size-11", ring(fig[part] === name))}
              style={part === "skin" ? undefined : { background: color }}
            >
              {part === "skin" && <FigFace colors={figColors(wearing)} />}
            </button>
          );
        })}
      </div>
    </div>
  ));
}

/** The colour behind her profile. Ellie, Dec 28: "you could probably change your background color if you wanted", apart from the fig's. */
export function PageColorPicker({ titleId, onError }: { titleId: string; onError(message: string): void }) {
  const fig = useFig();
  const keep = useKeepFig(onError);
  const colors = useRef<HTMLDivElement>(null);
  const now = fig.page ?? fig.background;
  return (
    <>
      <div className="flex min-h-11 items-center justify-between">
        <h2 id={titleId} className={fieldTitle}>Page color</h2>
        {fig.page && (
          <button
            type="button"
            onClick={() => {
              // This button goes as it's tapped, so the focus moves to the colour it picked.
              colors.current?.querySelector<HTMLElement>(`[data-color="${fig.background}"]`)?.focus();
              keep({ ...fig, page: null });
            }}
            className="-mr-3 min-h-11 rounded-btn px-3 text-[15px] leading-5 font-medium text-fig hover:text-ink focus-visible:outline-ink"
          >
            Match my fig
          </button>
        )}
      </div>
      <div ref={colors} role="radiogroup" aria-labelledby={titleId} className={row}>
        {Object.entries(FIG_PARTS.background).map(([name, color]) => (
          <button
            key={name}
            type="button"
            role="radio"
            data-color={name}
            aria-checked={now === name}
            aria-label={named(name)}
            onClick={() => keep({ ...fig, page: name as PageColor })}
            className={clsx("size-11 shrink-0 rounded-full", ring(now === name))}
            style={{ background: color }}
          />
        ))}
      </div>
    </>
  );
}

/** Ellie, Dec 27: "I kind of want to be able to add a little plate to your own profile". */
export function ProfilePlate({ onError }: { onError(message: string): void }) {
  const plate = usePlate();
  return (
    <PlatePicker<PlateName | null>
      none
      value={plate}
      onChange={(next) => {
        try {
          if (next) window.localStorage.setItem(PLATE_KEY, next);
          else window.localStorage.removeItem(PLATE_KEY);
          onError("");
        } catch {
          onError("There isn't room on this device to keep the plate.");
        }
        watching.forEach((changed) => changed());
      }}
    />
  );
}

/** Her fig, on her plate if she has one. Fills its round, positioned box. */
function Face({ peeking }: { peeking?: boolean }) {
  const plate = usePlate();
  const fig = <FigFace colors={figColors(useFig())} peeking={peeking} />;
  return plate ? <Plate name={plate}>{fig}</Plate> : fig;
}

const face = "relative isolate flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-fig/25 bg-lilac text-fig";

/** Her fig, small, to look at. */
export function ProfilePicture({ className }: { className: string }) {
  return <span aria-hidden data-profile-photo className={clsx(face, className)}><Face /></span>;
}

/** The way to her profile. */
export function ProfileLink() {
  return (
    <Link href="/profile" aria-label="Your profile" className={clsx(face, "size-11 focus-visible:outline-ink")}>
      <Face />
    </Link>
  );
}

/**
 * The top of her profile and of Edit profile: her colour, with her fig half on it and half on the white below. Ellie,
 * Dec 28, picked it in Paper: who she is stays on the colour, "the white part being just for the recipes".
 */
export function ProfileTop({ back, edit, children }: { back: React.ReactNode; edit?: React.ReactNode; children: React.ReactNode }) {
  const known = useKnown();
  const fig = useFig();
  return (
    <header
      data-profile-card
      data-page-color
      // Up over the page's top padding. The colour fades in once it can be read, rather than starting as someone else's.
      className="relative -mx-5 -mt-[calc(1.25rem+env(safe-area-inset-top))] pt-[calc(1.25rem+env(safe-area-inset-top))] transition-colors duration-200 [--pic:clamp(128px,42vw,164px)] motion-reduce:transition-none sm:mt-0 sm:rounded-t-[28px] sm:pt-5"
      style={known ? { backgroundColor: pageColor(fig) } : undefined}
    >
      <div className="flex items-center justify-between px-5">
        {back}
        {edit}
      </div>
      <div className="flex min-h-[calc(var(--pic)/2+4px)] flex-col justify-end pt-3 pr-5 pb-3 pl-[calc(var(--pic)+36px)]">{children}</div>
      <div data-profile-sheet className="relative h-[calc(var(--pic)/2)] rounded-t-[28px] bg-white">
        <span aria-hidden data-profile-photo className="absolute -top-[calc(var(--pic)/2)] left-5 size-(--pic) rounded-full bg-white p-[5px]">
          <span className={clsx("relative isolate flex size-full items-center justify-center overflow-hidden rounded-full transition-opacity duration-200 motion-reduce:transition-none", !known && "opacity-0")}>
            <Face peeking />
          </span>
        </span>
      </div>
    </header>
  );
}

/** Both buttons on the colour are white. */
export const onColor = "bg-white! hover:bg-white/80!";
/** Her name, the same size to read and to edit. Smaller on the smallest phones, where there's less room beside the fig. */
export const nameText = "text-[28px] leading-9 font-medium tracking-[-0.02em] max-[360px]:text-[22px] max-[360px]:leading-7";
