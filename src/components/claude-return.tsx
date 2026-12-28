"use client";

/**
 * Back from Claude (Ellie, Dec 27: "can u detect when u copy the Claude prompt and then leave the app?"). Once she has
 * copied for Claude, left and come back, a small card offers to paste the reply, on Plan next week or on Plan, where the
 * iPhone app starts if iOS closed it meanwhile. One tap reads the clipboard and the week opens with Add to plan in sight.
 *
 * It can't paste by itself: iOS only lets a page read the clipboard during a tap, and then asks with its own Paste bubble.
 */
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { clsx } from "clsx";
import { backFromTrip, endTrip, leaveOnTrip, tripStore } from "@/lib/plan/claude-trip";
import { COPY_TITLE } from "@/lib/plan/checkin";
import { lastWeekAction } from "@/lib/plan/checkin-actions";
import type { SavedNumbers } from "@/lib/plan/types";
import { useFocusTrap } from "./deck/use-focus-trap";
import { soft } from "./week-checkin/styles";
import { WeekReview } from "./week-checkin/week-review";

export function ClaudeReturn() {
  const pathname = usePathname();
  const recipes = useSearchParams().get("view") === "recipes";
  const [back, setBack] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  /** What was pasted, while its sheet is open. "" is a sheet with an empty box, for when the clipboard couldn't be read. */
  const [reply, setReply] = useState<string | null>(null);

  /** Figg's own numbers for the pasted week's totals, fetched while the card waits so they're there when it opens. */
  const [saved, setSaved] = useState<SavedNumbers[] | null>(null);

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "hidden") return leaveOnTrip(tripStore(), Date.now());
      setHint(null);
      setBack(backFromTrip(tripStore(), Date.now()));
    };
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
    // Again on each page, since a copy or a paste may have happened since.
  }, [pathname]);

  const plan = pathname === "/" && !recipes;
  const shown = back && (plan || pathname === "/plan/import");
  useEffect(() => {
    if (!shown) return;
    let on = true;
    // Without them the totals are Claude's own.
    lastWeekAction().then((w) => w.saved ?? [], () => []).then((s) => on && setSaved(s));
    return () => {
      on = false;
    };
  }, [shown]);

  async function paste() {
    let text = "";
    try {
      // Nothing may come before this: Safari allows it only inside the tap itself.
      text = await navigator.clipboard.readText();
    } catch {
      // Refused, or the bubble was tapped away. The box in the sheet still takes a paste by hand.
    }
    // Her own message is still there when she came back without copying the reply.
    if (text.startsWith(COPY_TITLE)) return setHint("Copy Claude's reply first");
    if (text.trim() && !text.includes('"meals"')) return setHint("Copy Claude's whole reply");
    setHint(null);
    setReply(text);
  }
  const done = () => {
    endTrip(tripStore());
    setBack(false);
  };

  if (reply !== null) {
    return (
      <ReplySheet
        reply={reply}
        saved={saved}
        onChange={setReply}
        onClose={() => setReply(null)}
        onAdded={() => {
          setReply(null);
          done();
        }}
      />
    );
  }
  if (!shown) return null;
  return (
    <section
      aria-label="Back from Claude"
      data-claude-return
      className={clsx(
        "sheet-up fixed inset-x-4 z-30 mx-auto flex max-w-md items-center gap-1 rounded-[20px] border border-black/[0.06] bg-white py-2.5 pr-1 pl-4 shadow-[0_8px_32px_rgba(0,0,0,0.16)]",
        plan ? "bottom-[calc(108px+env(safe-area-inset-bottom))]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]",
      )}
    >
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[15px] leading-6 font-medium">Got Claude&apos;s reply?</h2>
        <p role="status" className="truncate text-[13px] leading-5 text-secondary">{hint ?? "Copy it, then paste it here"}</p>
      </div>
      <button type="button" onClick={() => void paste()} className="h-11 shrink-0 rounded-btn bg-fig px-5 text-[15px] font-medium text-white hover:opacity-90">
        Paste
      </button>
      <button type="button" aria-label="Not now" onClick={done} className="flex size-11 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-stone">
        <X aria-hidden size={20} strokeWidth={1.75} />
      </button>
    </section>
  );
}

function ReplySheet({ reply, saved, onChange, onClose, onAdded }: { reply: string; saved: SavedNumbers[] | null; onChange(v: string): void; onClose(): void; onAdded(): void }) {
  const panel = useRef<HTMLDivElement>(null);
  /** The box shows only when nothing could be read, and then stays. */
  const [box] = useState(() => reply.trim() === "");
  useFocusTrap(panel);
  useEffect(() => {
    panel.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40">
      <div aria-hidden onClick={onClose} className="fade-in absolute inset-0 bg-white/60 backdrop-blur-sm" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Next week from Claude"
        tabIndex={-1}
        className="sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[82dvh] max-w-md flex-col rounded-t-[28px] border border-b-0 border-black/[0.06] bg-white pt-4 shadow-[0_-8px_32px_rgba(0,0,0,0.08)] outline-none"
      >
        <div className="flex min-h-11 items-center justify-between gap-3 px-5">
          <h2 className="text-[20px] leading-7 font-medium">Next week</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn">
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5">
          {box && (
            <textarea
              aria-label="Claude's reply"
              value={reply}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Paste Claude's whole reply here"
              className={clsx(soft, "!bg-card mt-3 max-h-40 min-h-28")}
            />
          )}
          <WeekReview reply={reply} saved={saved} onAdded={onAdded} />
          {/* The review's own button brings its room below; without one the sheet needs some. */}
          <div className="h-6 [div:has(.sticky)+&]:hidden" />
        </div>
      </div>
    </div>
  );
}
