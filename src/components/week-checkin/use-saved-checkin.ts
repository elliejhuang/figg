"use client";

import { useEffect, useRef, useState } from "react";
import { EMPTY_STATE, STORAGE_KEY, reviveState, type CheckinState } from "@/lib/plan/checkin";

/** Saving must never throw: a full or blocked store just means this change isn't kept. */
function store(state: CheckinState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

/**
 * What she has filled in for Claude, kept on this device: About me and the week's notes. Plan next week and Account both
 * edit this one copy, so a change in either is in the other.
 */
export function useSavedCheckin() {
  const [state, setState] = useState<CheckinState>(EMPTY_STATE);
  const [loaded, setLoaded] = useState(false);
  // What she has actually entered, a step ahead of what's drawn: saving and copying read this, so a slow phone can't
  // save or send an older version.
  const latest = useRef(EMPTY_STATE);
  const started = useRef(false);

  // Prefill from the device, once.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch {}
    // Anything typed before this ran is newer than what was saved.
    const early = latest.current;
    const typed = Object.entries(early).filter(([k, v]) => k !== "text" && v !== EMPTY_STATE[k as keyof CheckinState]);
    const words = Object.entries(early.text).filter(([, v]) => v);
    const old = reviveState(raw);
    const saved: CheckinState = { ...old, ...Object.fromEntries(typed), text: { ...old.text, ...Object.fromEntries(words) } };
    latest.current = saved;
    setState(saved);
    setLoaded(true);
  }, []);

  // Auto-save shortly after any change, and once more when the page is left, by closing it or by a link inside the app.
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => store(latest.current), 250);
    return () => clearTimeout(t);
  }, [state, loaded]);
  useEffect(() => {
    // Before the saved copy has been read there is nothing to keep, only something to lose.
    if (!loaded) return;
    const flush = () => store(latest.current);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [loaded]);

  const patch = (p: Partial<CheckinState>) => {
    latest.current = { ...latest.current, ...p };
    setState(latest.current);
  };
  return { state, latest, patch };
}
