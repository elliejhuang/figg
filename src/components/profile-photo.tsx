"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Camera, User } from "lucide-react";
import { clsx } from "clsx";
import { PHOTO_KEY, PHOTO_SOURCE_KEY, PLATE_KEY } from "@/lib/plan/checkin";
import { isPlate, type PlateName } from "@/lib/plates";
import { CENTRED } from "@/lib/photo-crop";
import { Plate } from "./plate";
import { PlatePicker } from "./plate-picker";
import { PhotoSheet, readPhoto, type PhotoSource } from "./week-checkin/photo-sheet";

/** What the sheet opens on: the uncropped photo if it was kept, else the round one itself. */
function savedSource(photo: string): PhotoSource {
  try {
    const o = JSON.parse(window.localStorage.getItem(PHOTO_SOURCE_KEY) ?? "") as PhotoSource;
    if (o.src.startsWith("data:image/") && [o.crop.x, o.crop.y, o.crop.zoom].every(Number.isFinite)) return o;
  } catch {}
  return { src: photo, crop: CENTRED };
}

/* The plate her photo sits on, kept on this device like the photo. */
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

/** A photo on her plate, or just the photo while she has none. Fills its round, positioned box. */
function OnPlate({ children }: { children: React.ReactNode }) {
  const plate = usePlate();
  return plate ? <Plate name={plate}><span className="flex size-full items-center justify-center bg-lilac">{children}</span></Plate> : children;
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

/** Her round photo, kept on this device. Tap it to add, change or re-crop it. `hint` shows a small camera on it. */
export function ProfilePhoto({ className, hint, onError }: { className: string; hint: boolean; onError(message: string): void }) {
  const [photo, setPhoto] = useState("");
  const [adjusting, setAdjusting] = useState<PhotoSource | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PHOTO_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading localStorage can only happen after mount
      if (saved?.startsWith("data:image/")) setPhoto(saved);
    } catch {}
  }, []);

  async function pick(file: File) {
    onError("");
    try {
      setAdjusting(await readPhoto(file));
    } catch {
      setAdjusting(null);
      onError("That photo couldn't be opened. Try another one.");
    }
  }

  function keep(next: string, source: PhotoSource) {
    setAdjusting(null);
    setPhoto(next);
    onError("");
    try {
      // The old uncropped copy goes first: it's the big one, and it no longer matches.
      window.localStorage.removeItem(PHOTO_SOURCE_KEY);
      window.localStorage.setItem(PHOTO_KEY, next);
    } catch {
      onError("There isn't room on this device to keep the photo.");
      return;
    }
    try {
      window.localStorage.setItem(PHOTO_SOURCE_KEY, JSON.stringify(source));
    } catch {} // Only means it can't be zoomed back out later.
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void pick(file);
        }}
      />
      <button
        type="button"
        aria-label="Change photo"
        onClick={() => (photo ? setAdjusting(savedSource(photo)) : input.current?.click())}
        className={clsx("relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", className)}
      >
        <span data-profile-photo className="relative isolate flex size-full items-center justify-center overflow-hidden rounded-full bg-lilac text-fig">
          <OnPlate>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data URL kept on this device
              <img src={photo} alt="" className="size-full object-cover" />
            ) : (
              <User aria-hidden size={20} strokeWidth={1.75} />
            )}
          </OnPlate>
        </span>
        <span aria-hidden className={clsx("absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-fig text-white transition-opacity duration-200", hint ? "opacity-100" : "opacity-0")}>
          <Camera size={12} strokeWidth={1.75} />
        </span>
      </button>
      {adjusting && <PhotoSheet key={adjusting.src} source={adjusting} onPickAnother={() => input.current?.click()} onSave={keep} onClose={() => setAdjusting(null)} />}
    </>
  );
}

const none = () => () => {};
const readSaved = () => {
  try {
    const saved = window.localStorage.getItem(PHOTO_KEY);
    return saved?.startsWith("data:image/") ? saved : "";
  } catch {
    return "";
  }
};

const face = "relative isolate flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-fig/25 bg-lilac text-fig";

/** Her photo to look at, or a plain person until she adds one. */
function Face({ icon }: { icon: number }) {
  const photo = useSyncExternalStore(none, readSaved, () => "");
  return (
    <OnPlate>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL kept on this device
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        <User aria-hidden size={icon} strokeWidth={1.75} />
      )}
    </OnPlate>
  );
}

/** The way to her profile. */
export function ProfileLink() {
  return (
    <Link href="/profile" aria-label="Your profile" className={clsx(face, "size-11 focus-visible:outline-ink")}>
      <Face icon={20} />
    </Link>
  );
}

/** The top of her profile: who she is and how much she has made. Editing any of it is on its own page. */
export function ProfileCard({ name, made }: { name: string; made: number }) {
  return (
    <header data-profile-card className="mt-4 rounded-[24px] bg-card p-5">
      <div className="flex items-center gap-4">
        <span className={clsx(face, "size-[72px]")}><Face icon={28} /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em] [overflow-wrap:anywhere]">{name || "Your profile"}</h1>
          {made > 0 && <p className="text-[15px] leading-5 text-secondary tabular-nums">{made} {made === 1 ? "meal" : "meals"}</p>}
        </div>
      </div>
      <Link href="/account" className="btn mt-5 w-full">Edit profile</Link>
    </header>
  );
}
