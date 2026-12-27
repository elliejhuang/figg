"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Share, X } from "lucide-react";
import { PeekingFig } from "@/components/peeking-fig";
import { useFocusTrap } from "@/components/deck/use-focus-trap";
import { invite, takeBackInvite } from "@/lib/auth/actions";
import { inviteMessage } from "@/lib/auth/rules";
import { OFFLINE } from "./offline";

export type Invited = { id: number; email: string; name: string | null; joined: boolean };

const round = "flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline-white";

/** Inviting, and who has been: a dark fig sheet (Ellie, Dec 27: "dark purple, and then maybe like a fig in the bottom right corner"). */
export function InviteSheet({ invited, onToast, onClose }: { invited: Invited[]; onToast(text: string): void; onClose(): void }) {
  const [friend, setFriend] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);

  useFocusTrap(panel);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const share = async (to: string) => {
    const text = inviteMessage(window.location.origin, to);
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      onToast("Invite copied");
    } catch (e) {
      // Closing the share sheet isn't a problem to report.
      if ((e as Error).name !== "AbortError") setError("The invite couldn’t be shared from here.");
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const { error: text } = await invite(friend).catch(() => OFFLINE);
    setBusy(false);
    if (text) return setError(text);
    setError(null);
    setFriend("");
    onToast("Invited. Send them the message.");
  };

  return (
    <div className="fixed inset-0 z-40">
      <div aria-hidden onClick={onClose} className="fade-in absolute inset-0 bg-white/60 backdrop-blur-sm" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        tabIndex={-1}
        className="sheet-up absolute inset-x-0 bottom-0 mx-auto flex max-h-[calc(100%-2rem)] max-w-md flex-col overflow-hidden rounded-t-[28px] bg-[#3a2142] text-white shadow-[0_-8px_32px_rgba(0,0,0,0.12)] outline-none"
      >
        <PeekingFig size="15rem" />
        <div className="relative overflow-y-auto px-5 pt-4 pb-[calc(10.5rem+env(safe-area-inset-bottom))]">
          <div className="flex min-h-11 items-center justify-between">
            <h2 id="invite-title" className="text-[20px] leading-7 font-medium">Invite a friend</h2>
            <button type="button" onClick={onClose} aria-label="Close" className={`${round} -mr-2`}>
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>
          <form onSubmit={add} noValidate className="mt-3 flex gap-2">
            <input
              aria-label="Their email"
              aria-invalid={!!error}
              aria-describedby={error ? "invite-error" : undefined}
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="off"
              placeholder="Your friend’s email"
              className="field min-w-0 flex-1 border-transparent! bg-white! text-ink"
              value={friend}
              onChange={(e) => {
                setFriend(e.target.value);
                setError(null);
              }}
            />
            <button type="submit" disabled={busy} className="btn shrink-0 border-transparent! bg-rose! text-ink">Invite</button>
          </form>
          {error && <p id="invite-error" role="alert" className="mt-2 text-[13px] leading-5 text-rose">{error}</p>}
          {invited.length > 0 && (
            <ul className="mt-4">
              {invited.map((p) => (
                <li key={p.id} className="flex min-h-14 items-center gap-1 border-b border-white/15 last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] leading-5 font-medium">{(p.joined && p.name) || p.email}</p>
                    <p className="text-[13px] leading-[18px] text-white/75">{p.joined ? "Joined" : "Hasn’t joined yet"}</p>
                  </div>
                  {!p.joined && (
                    <>
                      <button type="button" onClick={() => share(p.email)} aria-label={`Send the invite to ${p.email}`} className={round}>
                        <Share size={20} strokeWidth={1.75} />
                      </button>
                      <button type="button" onClick={() => takeBackInvite(p.id).catch(() => setError(OFFLINE.error))} aria-label={`Take back the invite to ${p.email}`} className={`${round} -mr-2`}>
                        <X size={20} strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
