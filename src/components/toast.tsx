"use client";

/** What just happened, at the bottom of the screen, with a way back. `choices` are a few things she might want to say about it, `about` which meal they're for when that isn't clear. */
export type ToastShown = { id: number; text: string; undo?: unknown; about?: string; choices?: readonly string[] };

export function ToastBar({ toast, onUndo, onChoose }: { toast: ToastShown | null; onUndo(): void; onChoose?(choice: string): void }) {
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
        (toast.choices ? (
          // Two short rows (Ellie, Jan 1: "this toast is now like really big ... I like smaller"). Its corners are the buttons' plus the 6px around them.
          <div key={toast.id} className="wheel-fade pointer-events-auto w-full max-w-[350px] rounded-[20px] bg-ink p-1.5 text-white shadow-[0_8px_32px_rgba(0,0,0,0.16)]">
            {bar}
            {toast.about && <p className="-mt-1 mb-2 truncate px-4 text-[13px] leading-5 text-white/75">{toast.about}</p>}
            <div role="group" aria-label={toast.about ?? "Plan it again?"} className="flex gap-1.5">
              {toast.choices.map((label) => (
                <button key={label} type="button" onClick={() => onChoose?.(label)} className="min-h-11 flex-auto rounded-btn bg-white/15 px-2 text-[14px] leading-[18px] font-medium text-white transition-colors duration-150 hover:bg-white/25 focus-visible:outline-white max-[359px]:px-1 max-[359px]:text-[13px]">
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div key={toast.id} className="wheel-fade pointer-events-auto max-w-full rounded-toast bg-ink p-1 text-white shadow-[0_8px_32px_rgba(0,0,0,0.16)]">{bar}</div>
        ))}
    </div>
  );
}
