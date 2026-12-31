"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, X } from "lucide-react";
import { clsx } from "clsx";
import { createFlick } from "@/lib/flick";
import { useFocusTrap } from "./deck/use-focus-trap";

/** Slides the sheet away; `then` runs once it's gone. */
type CloseSheet = (then?: () => void) => void;
const Close = createContext<CloseSheet>(() => {});
/** For what's inside a sheet. */
export const useCloseSheet = () => useContext(Close);

/** A white sheet from the bottom, as tall as what's in it. Drag its top down, tap outside or press Escape to close it. */
export function BottomSheet({ label, title, back = false, children, onClose }: {
  label: string;
  title: ReactNode;
  /** A Back button before the title, for a sheet opened by mistake. Otherwise there's an X after it. */
  back?: boolean;
  children: ReactNode;
  onClose(): void;
}) {
  const [shown, setShown] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef<{ y: number; flick: ReturnType<typeof createFlick> } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const finish = useRef<(() => void) | null>(null);
  const close = (then?: () => void) => {
    if (finish.current) return;
    setShown(false);
    setDragY(null);
    finish.current = () => {
      finish.current = null;
      clearTimeout(timer.current);
      onClose();
      then?.();
    };
    // Normally the end of the slide closes it (below); this is for when there is no slide to end.
    clearTimeout(timer.current);
    timer.current = setTimeout(() => finish.current?.(), 450);
  };

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setShown(true);
      panel.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer.current);
    };
  }, []);

  useFocusTrap(panel);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-40">
      <div
        aria-hidden
        onClick={() => close()}
        className={clsx(
          "absolute inset-0 bg-white/60 backdrop-blur-sm transition-opacity duration-200 ease-out",
          shown ? "opacity-100" : "opacity-0",
        )}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onTransitionEnd={(e) => e.target === e.currentTarget && finish.current?.()}
        className={clsx(
          "absolute inset-x-0 bottom-0 mx-auto flex max-h-[82dvh] max-w-md flex-col rounded-t-[28px] border border-b-0 border-black/[0.06] bg-white shadow-[0_-8px_32px_rgba(0,0,0,0.08)] outline-none",
          dragY === null && "transition-[transform,opacity] duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:duration-150",
          // Leaves the way it came, downwards, from wherever the finger let go. Reduced motion only fades.
          dragY === null && (shown ? "[transform:translateY(0)]" : "[transform:translateY(100%)] motion-reduce:opacity-0"),
          dragY === null && "motion-reduce:![transform:none]",
        )}
        style={dragY !== null ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        {/* Handle + header: drag down to dismiss */}
        <div
          className="touch-none px-5 pt-2.5 pb-3"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            start.current = { y: e.clientY, flick: createFlick() };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!start.current) return;
            start.current.flick.add(e.clientY, performance.now());
            setDragY(Math.max(0, e.clientY - start.current.y));
          }}
          onPointerUp={(e) => {
            const s = start.current;
            start.current = null;
            if (!s) return;
            const dy = e.clientY - s.y;
            const v = s.flick.speed(performance.now());
            if (dy > 110 || (v > 0.6 && dy > 30)) close();
            else setDragY(null);
          }}
          onPointerCancel={() => {
            start.current = null;
            setDragY(null);
          }}
        >
          <div aria-hidden className="mx-auto h-1 w-9 rounded-full bg-black/15" />
          <div className={clsx("mt-3 flex items-center gap-3", !back && "justify-between")}>
            {back && (
              <button type="button" onClick={() => close()} aria-label="Back" className="icon-btn shrink-0">
                <ChevronLeft size={20} strokeWidth={1.75} />
              </button>
            )}
            <h2 className="flex min-w-0 items-center gap-2 text-[20px] leading-7 font-medium text-ink">{title}</h2>
            {!back && (
              <button type="button" onClick={() => close()} aria-label="Close" className="icon-btn shrink-0">
                <X size={20} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
        <Close value={close}>{children}</Close>
      </div>
    </div>
  );
}
