"use client";

/** The purple "Paste here" sheet, and the week it turns into. When it shows is decided in claude-return.tsx. */
import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, X } from "lucide-react";
import { clsx } from "clsx";
import { COPY_TITLE, endTrip, stayOnTrip, tripStore } from "@/lib/plan/claude-trip";
import { lastWeekAction } from "@/lib/plan/checkin-actions";
import type { SavedNumbers } from "@/lib/plan/types";
import { useFocusTrap } from "./deck/use-focus-trap";
import { soft } from "./week-checkin/styles";
import { WeekReview } from "./week-checkin/week-review";

export function ClaudeReturnSheet({ onDone }: { onDone(): void }) {
  const [hint, setHint] = useState<string | null>(null);
  /** What was pasted, once something was. "" is an empty box to paste into by hand, for when the clipboard couldn't be read. */
  const [reply, setReply] = useState<string | null>(null);
  /** Figg's own numbers for the pasted week's totals, fetched while the sheet waits so they're there when it opens. */
  const [saved, setSaved] = useState<SavedNumbers[] | null>(null);

  useEffect(() => {
    let on = true;
    // Without them the totals are Claude's own.
    lastWeekAction().then((w) => w.saved ?? [], () => []).then((s) => on && setSaved(s));
    // What it said about the clipboard is out of date once she has been away again.
    const fresh = () => setHint(null);
    document.addEventListener("visibilitychange", fresh);
    return () => {
      on = false;
      document.removeEventListener("visibilitychange", fresh);
    };
  }, []);

  async function paste() {
    let text = "";
    try {
      // Nothing may come before this: Safari allows it only inside the tap itself.
      text = await navigator.clipboard.readText();
    } catch {
      // Refused, or the bubble was tapped away. The box that shows next still takes a paste by hand.
    }
    // Her own message is still there when she came back without copying the reply.
    if (text.startsWith(COPY_TITLE)) return setHint("Copy Claude's reply first");
    if (text.trim() && !text.includes('"meals"')) return setHint("Copy Claude's whole reply");
    setHint(null);
    setReply(text);
  }
  const close = () => {
    stayOnTrip(tripStore(), Date.now());
    onDone();
  };
  const added = () => {
    endTrip(tripStore());
    onDone();
  };

  if (reply !== null) return <ReplySheet reply={reply} saved={saved} onChange={setReply} onClose={close} onAdded={added} />;
  return (
    <Sheet key="paste" purple label="Paste Claude's reply" title="Got Claude's reply?" onClose={close}>
      <div className="px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <button type="button" onClick={() => void paste()} className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-[24px] bg-lilac text-[17px] leading-6 font-semibold text-fig hover:brightness-95 focus-visible:outline-white">
          <ClipboardPaste aria-hidden size={28} strokeWidth={1.75} />
          Paste here
        </button>
        <p role="status" className="mt-3 text-center text-[13px] leading-5 text-white/90">{hint ?? "Copy it in Claude, then tap to paste"}</p>
      </div>
    </Sheet>
  );
}

function ReplySheet({ reply, saved, onChange, onClose, onAdded }: { reply: string; saved: SavedNumbers[] | null; onChange(v: string): void; onClose(): void; onAdded(): void }) {
  /** The box shows only when nothing could be read, and then stays. */
  const [box] = useState(() => reply.trim() === "");
  return (
    <Sheet label="Next week from Claude" title="Next week" onClose={onClose}>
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
    </Sheet>
  );
}

function Sheet({ label, title, purple, onClose, children }: { label: string; title: string; purple?: boolean; onClose(): void; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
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
    <div className="fixed inset-0 z-50">
      <div aria-hidden onClick={onClose} className="fade-in absolute inset-0 bg-white/60 backdrop-blur-sm" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={clsx(
          "sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[82dvh] max-w-md flex-col rounded-t-[28px] pt-4 shadow-[0_-8px_32px_rgba(0,0,0,0.08)] outline-none",
          purple ? "bg-fig text-white" : "border border-b-0 border-black/[0.06] bg-white",
        )}
      >
        <div className="flex min-h-11 items-center justify-between gap-3 px-5">
          <h2 className="text-[20px] leading-7 font-medium">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={purple ? "-mr-2 flex size-11 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-white" : "icon-btn"}>
            <X aria-hidden size={20} strokeWidth={1.75} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
