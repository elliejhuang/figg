"use client";

import { clsx } from "clsx";

/** What just happened, at the bottom of the screen, with a way back. `ask` is one more thing she might want to say about it, `why` a few quick reasons. */
export type ToastShown = { id: number; text: string; undo?: unknown; ask?: { label: string; onPress(): void }; why?: { options: readonly string[]; picked: string | null; onPick(reason: string): void } };

export function ToastBar({ toast, onUndo }: { toast: ToastShown | null; onUndo(): void }) {
  const bar = toast && (
    <div className="flex items-center gap-3 pl-4">
      <span className="min-w-0 flex-1 truncate text-[15px] leading-5">{toast.text}</span>
      {!!toast.undo && (
        <button type="button" onClick={onUndo} data-toast-undo className="h-11 shrink-0 rounded-btn px-4 text-[15px] font-medium text-white hover:bg-white/15 focus-visible:-outline-offset-2 focus-visible:outline-white">
          Undo
        </button>
      )}
    </div>
  );
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(7.5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-5">
      {toast &&
        (toast.ask ? (
          // Its corners are the button's plus the 8px around it.
          <div key={toast.id} className="wheel-fade pointer-events-auto w-full max-w-[350px] rounded-[22px] bg-ink p-2 text-white shadow-[0_8px_32px_rgba(0,0,0,0.16)]">
            {bar}
            {toast.why && (
              <div role="group" aria-label="Why?" className="mt-1 flex flex-wrap gap-1.5">
                {toast.why.options.map((reason) => {
                  const on = reason === toast.why!.picked;
                  return (
                    <button key={reason} type="button" aria-pressed={on} onClick={() => toast.why!.onPick(reason)} className={clsx("h-11 flex-auto rounded-btn px-2 text-[14px] leading-5 font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-white", on ? "bg-white text-ink" : "bg-white/15 text-white")}>
                      {reason}
                    </button>
                  );
                })}
              </div>
            )}
            <button type="button" onClick={toast.ask.onPress} className="mt-1.5 h-11 w-full rounded-btn bg-lilac px-4 text-[15px] leading-5 font-medium text-ink hover:brightness-[0.97] focus-visible:outline-white">
              {toast.ask.label}
            </button>
          </div>
        ) : (
          <div key={toast.id} className="wheel-fade pointer-events-auto max-w-full rounded-toast bg-ink p-1 text-white shadow-[0_8px_32px_rgba(0,0,0,0.16)]">{bar}</div>
        ))}
    </div>
  );
}
