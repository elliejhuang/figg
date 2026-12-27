"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Camera, User } from "lucide-react";
import { clsx } from "clsx";
import { PHOTO_KEY, PHOTO_SOURCE_KEY } from "@/lib/plan/checkin";
import { CENTRED } from "@/lib/photo-crop";
import { PhotoSheet, readPhoto, type PhotoSource } from "./week-checkin/photo-sheet";

/** What the sheet opens on: the uncropped photo if it was kept, else the round one itself. */
function savedSource(photo: string): PhotoSource {
  try {
    const o = JSON.parse(window.localStorage.getItem(PHOTO_SOURCE_KEY) ?? "") as PhotoSource;
    if (o.src.startsWith("data:image/") && [o.crop.x, o.crop.y, o.crop.zoom].every(Number.isFinite)) return o;
  } catch {}
  return { src: photo, crop: CENTRED };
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
        <span data-profile-photo className="flex size-full items-center justify-center overflow-hidden rounded-full bg-white text-secondary">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data URL kept on this device
            <img src={photo} alt="" className="size-full object-cover" />
          ) : (
            <User aria-hidden size={20} strokeWidth={1.75} />
          )}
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

/** The way to her profile: her photo, or a plain person until she adds one. */
export function ProfileLink() {
  const photo = useSyncExternalStore(none, readSaved, () => "");
  return (
    <Link href="/profile" aria-label="Your meals" className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-fig/25 bg-lilac text-fig focus-visible:outline-ink">
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL kept on this device
        <img src={photo} alt="" className="size-full object-cover" />
      ) : (
        <User aria-hidden size={20} strokeWidth={1.75} />
      )}
    </Link>
  );
}
