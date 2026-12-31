"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { FIG_KEY, PLATE_KEY } from "@/lib/plan/checkin";
import { FIG_PARTS, figColors, pageColor, readFig, type FigPart, type PageColor, type ProfileFig } from "@/lib/profile-fig";
import { saveFace } from "@/lib/friends/actions";
import type { SavedFace } from "@/lib/friends/types";
import { isPlate, type PlateName } from "@/lib/plates";
import { FigFace, FigInside } from "./fig";
import { Plate } from "./plate";
import { PlatePicker } from "./plate-picker";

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

/** What each row of choices is called, inside "Your fig". */
export const pickTitle = "text-[13px] leading-5 text-secondary";

const PARTS: [FigPart, string][] = [["skin", "Skin"], ["inside", "Inside"], ["background", "Background"]];

/** Ellie, Dec 28: "I like this idea that u customize a figg as ur pfp instead of a real photo". */
export function ProfileFigPicker({ onError }: { onError(message: string): void }) {
  const fig = useFig();
  const keep = useKeepFig(onError);
  return PARTS.map(([part, label]) => (
    <div key={part}>
      <h3 className={pickTitle}>{label}</h3>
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
              style={part === "background" ? { background: color } : undefined}
            >
              {part === "skin" && <FigFace colors={figColors(wearing)} />}
              {/* Ellie, Dec 28: seeds on these, "so that it's clear what it means". */}
              {part === "inside" && <FigInside colors={figColors(wearing)} />}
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
        <h3 id={titleId} className={pickTitle}>Page color</h3>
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
  const known = useKnown();
  return (
    <PlatePicker<PlateName | null>
      // Drawn afresh once the plate can be read, so the row starts with it in view.
      key={String(known)}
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

/** How someone looks: their fig, and the plate it sits on if they have one. */
type Look = { fig: ProfileFig; plate: PlateName | null };

/** A fig, on its plate if it has one. Fills its round, positioned box. */
function FaceOf({ look: { fig, plate }, peeking }: { look: Look; peeking?: boolean }) {
  const face = <FigFace colors={figColors(fig)} peeking={peeking} />;
  return plate ? <Plate name={plate}>{face}</Plate> : face;
}

/** Hers, as this phone has it. */
function Face() {
  return <FaceOf look={{ fig: useFig(), plate: usePlate() }} />;
}

const face = "relative isolate flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-lilac text-fig";

/** Her fig, small, to look at. No outline: that's for things to tap. */
export function ProfilePicture({ className }: { className: string }) {
  return <span aria-hidden data-profile-photo className={clsx(face, className)}><Face /></span>;
}

/** Someone else's fig, small. Their name is always beside it, so screen readers skip it. No plate: at this size it's only noise. */
export function PersonPicture({ fig, className }: { fig: ProfileFig; className: string }) {
  return <span aria-hidden data-person-fig className={clsx(face, className)}><FigFace colors={figColors(fig)} /></span>;
}

/** What this phone and the account last agreed on, and when. Put away with the fig when someone else signs in here. */
const AGREED_KEY = "recipe-box:profile-face-saved@1";
const lookOf = (fig: string | null, plate: string | null) => JSON.stringify([fig === null ? null : readFig(fig), isPlate(plate) ? plate : null]);
const readAgreed = (): { look: string; at: number } | null => {
  try {
    const o = JSON.parse(window.localStorage.getItem(AGREED_KEY) ?? "null");
    return typeof o?.look === "string" && typeof o.at === "number" ? o : null;
  } catch {
    return null;
  }
};
const put = (key: string, value: string | null) => (value === null ? window.localStorage.removeItem(key) : window.localStorage.setItem(key, value));

/**
 * Keeps what others see the same as what's picked on this phone, and this phone the same as a newer pick on another one. Only
 * what was changed here since they last agreed is sent, so opening Figg on an old phone can't undo a new fig, and a change
 * that couldn't be saved is sent the next time. The first time they meet, the account's fig and plate win, but one that only
 * this phone has is kept and sent. Only for someone signed in.
 */
export function KeepFace({ saved }: { saved: SavedFace }) {
  const known = useKnown();
  const fig = useSyncExternalStore(watch, readFigText, () => null);
  const plate = usePlate();
  const waiting = useRef<(() => void) | null>(null);
  /** For when the phone has no room left to write it down. */
  const agreedHere = useRef<{ look: string; at: number } | null>(null);
  const { fig: theirFig, plate: theirPlate, at } = saved;
  useEffect(() => {
    waiting.current = null; // whatever was waiting has been changed since
    if (!known) return;
    const here = lookOf(fig, plate);
    const agree = (look: string, at: number) => {
      agreedHere.current = { look, at };
      try {
        put(AGREED_KEY, JSON.stringify(agreedHere.current));
      } catch {}
    };
    let agreed = agreedHere.current ?? readAgreed();
    if (at !== null && (!agreed || (at > agreed.at && here === agreed.look))) {
      const plateThere = isPlate(theirPlate) ? theirPlate : null;
      const next = agreed ? { fig: theirFig, plate: plateThere } : { fig: theirFig ?? fig, plate: plateThere ?? plate };
      try {
        put(FIG_KEY, next.fig);
        put(PLATE_KEY, next.plate);
      } catch {
        // No room: this phone keeps its old look and hasn't agreed to the new one, or it would send the old one over it.
        try {
          put(FIG_KEY, fig);
        } catch {}
        return;
      }
      agree(lookOf(theirFig, theirPlate), at);
      agreed = agreedHere.current;
      watching.forEach((changed) => changed());
      if (lookOf(next.fig, next.plate) !== here) return; // changed, so this runs again
    }
    if (agreed ? here === agreed.look : fig === null && plate === null) return;
    const send = () => {
      waiting.current = null;
      saveFace({ fig, plate })
        .then((r) => r.at && agree(here, r.at))
        .catch(() => {}); // not agreed, so it's sent again the next time this opens
    };
    waiting.current = send;
    // Trying colours on is several taps in a row; only where it lands is worth saving.
    const t = setTimeout(send, 400);
    return () => clearTimeout(t);
  }, [known, fig, plate, theirFig, theirPlate, at]);
  // Leaving before then still saves it.
  useEffect(() => () => waiting.current?.(), []);
  return null;
}

/** The way to her profile. */
export function ProfileLink() {
  return (
    <Link href="/profile" aria-label="Your profile" className={clsx(face, "size-11 border border-fig/25 focus-visible:outline-ink")}>
      <Face />
    </Link>
  );
}

/**
 * The top of her profile and of Edit profile: her colour, with her fig half on it and half on the white below. Ellie,
 * Dec 28, picked it in Paper: who she is stays on the colour, "the white part being just for the recipes". Once it was
 * live she moved the button (`action`) onto the white, beside the fig: "let's go with the wide edit button". On a friend's
 * profile that's Follow.
 */
export function ProfileTop({ back, action, look, children }: { back: React.ReactNode; action?: React.ReactNode; /** Someone else's. Without it, hers from this phone. */ look?: Look; children: React.ReactNode }) {
  const mine = { fig: useFig(), plate: usePlate() };
  const known = useKnown() || !!look;
  const { fig, plate } = look ?? mine;
  return (
    <header
      data-profile-card
      data-page-color
      // Up over the page's top padding. The colour fades in once it can be read, rather than starting as someone else's.
      className="relative -mx-5 -mt-[calc(1.25rem+env(safe-area-inset-top))] pt-[calc(1.25rem+env(safe-area-inset-top))] transition-colors duration-200 [--pic:clamp(128px,42vw,164px)] sm:mt-0 sm:rounded-t-[28px] sm:pt-5"
      style={known ? { backgroundColor: pageColor(fig) } : undefined}
    >
      <div className="px-5">{back}</div>
      <div className="flex min-h-[calc(var(--pic)/2+4px)] flex-col justify-end pt-3 pr-5 pb-3 pl-[calc(var(--pic)+36px)]">{children}</div>
      <div data-profile-sheet className="relative h-[calc(var(--pic)/2)] rounded-t-[28px] bg-white pt-4 pr-5 pl-[calc(var(--pic)+36px)]">
        {action && <div className="flex">{action}</div>}
        <span aria-hidden data-profile-photo className="absolute -top-[calc(var(--pic)/2)] left-5 size-(--pic) rounded-full bg-white p-1">
          <span className={clsx("relative isolate flex size-full items-center justify-center overflow-hidden rounded-full transition-opacity duration-200", !known && "opacity-0")}>
            <FaceOf look={{ fig, plate }} peeking />
          </span>
        </span>
      </div>
    </header>
  );
}

/** The top of a first visit: her colour behind the words, and her fig, big, half on it and half on the white below, as it will be on her profile. */
export function WelcomeTop({ children }: { children: React.ReactNode }) {
  const look = { fig: useFig(), plate: usePlate() };
  const known = useKnown();
  return (
    <header
      data-page-color
      className="relative -mx-5 -mt-[calc(1.25rem+env(safe-area-inset-top))] pt-[calc(1.25rem+env(safe-area-inset-top))] text-center transition-colors duration-200 [--pic:clamp(120px,24svh,220px)] sm:mt-0 sm:rounded-t-[28px] sm:pt-5"
      style={known ? { backgroundColor: pageColor(look.fig) } : undefined}
    >
      <div className="px-5 pb-[calc(var(--pic)/2+16px)]">{children}</div>
      <div className="relative h-[calc(var(--pic)/2+8px)] rounded-t-[28px] bg-white">
        <span aria-hidden data-profile-photo className="absolute -top-[calc(var(--pic)/2)] left-1/2 -ml-[calc(var(--pic)/2)] size-(--pic) rounded-full bg-white p-1">
          <span className={clsx("relative isolate flex size-full items-center justify-center overflow-hidden rounded-full transition-opacity duration-200", !known && "opacity-0")}>
            <FaceOf look={look} peeking />
          </span>
        </span>
      </div>
    </header>
  );
}

/** Edit profile and Following: grey on the white. Ellie, Dec 28: "make the grey slightly more visible". */
export const onWhite = "h-11 min-w-0 flex-1 items-center justify-center rounded-btn bg-pill px-3 text-[15px] leading-5 font-medium text-ink hover:bg-strong focus-visible:outline-ink";
/** The back button on the colour is white. */
export const onColor = "bg-white! hover:bg-white/80!";
/** Her name, the same size to read and to edit. Smaller on the smallest phones, where there's less room beside the fig. */
export const nameText = "text-[28px] leading-9 font-medium tracking-[-0.02em] max-[360px]:text-[22px] max-[360px]:leading-7";
