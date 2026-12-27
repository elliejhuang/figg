"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronLeft, Pencil, Share, X } from "lucide-react";
import { AboutMe } from "@/components/week-checkin/about-me";
import { useSavedCheckin } from "@/components/week-checkin/use-saved-checkin";
import { ProfilePhoto } from "@/components/profile-photo";
import { deleteAccount, invite, saveName, signOut, takeBackInvite } from "@/lib/auth/actions";
import { forgetOnLeave } from "@/lib/auth/device";
import { inviteMessage } from "@/lib/auth/rules";
import { TOAST_MS } from "@/lib/toast";

type Invited = { id: number; email: string; name: string | null; joined: boolean };

type Place = "photo" | "name" | "invite" | "leave";

const OFFLINE = { error: "That didn’t go through. Check your connection and try again." };

/** The next person on this phone mustn't be shown this one's saved pages. */
async function leave(work: () => Promise<{ error?: string } | void>) {
  const done = await work().catch(() => OFFLINE);
  if (done?.error) return done.error;
  await caches?.delete("pages-1").catch(() => {});
  window.location.replace("/sign-in");
}

async function forgetAndDelete() {
  forgetOnLeave(true);
  const done = await deleteAccount().catch(() => OFFLINE);
  if (done.error) forgetOnLeave(false);
  return done;
}

export function Account({ name, email, canInvite, canDelete, invited }: { name: string; email: string; canInvite: boolean; canDelete: boolean; invited: Invited[] }) {
  const [called, setCalled] = useState(name);
  const [friend, setFriend] = useState("");
  const [error, setError] = useState<{ at: Place; text: string } | null>(null);
  const checkin = useSavedCheckin();
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saved = useRef(name);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  const keepName = async () => {
    if (called.trim() === saved.current) return setCalled(saved.current);
    const { error: text } = await saveName(called).catch(() => OFFLINE);
    if (text) return setError({ at: "name", text });
    saved.current = called.trim();
    setError(null);
    setToast("Name saved");
  };

  const share = async (to: string) => {
    const text = inviteMessage(window.location.origin, to);
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      setToast("Invite copied");
    } catch (e) {
      // Closing the share sheet isn't a problem to report.
      if ((e as Error).name !== "AbortError") setError({ at: "invite", text: "The invite couldn’t be shared from here." });
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const { error: text } = await invite(friend).catch(() => OFFLINE);
    setBusy(false);
    if (text) return setError({ at: "invite", text });
    setError(null);
    setFriend("");
    setToast("Invited. Send them the message.");
  };

  const go = async (work: () => Promise<{ error?: string } | void>) => {
    setBusy(true);
    const text = await leave(work);
    if (!text) return;
    setBusy(false);
    setError({ at: "leave", text });
  };

  const problem = (at: Place) => error?.at === at && <p role="alert" className="mt-2 text-[13px] leading-5 text-warn">{error.text}</p>;

  return (
    <div className="mx-auto max-w-md">
      <Link href="/profile" aria-label="Back to your meals" className="icon-btn">
        <ChevronLeft size={20} strokeWidth={1.75} />
      </Link>
      <header className="mt-4 flex items-center gap-4">
        <ProfilePhoto className="size-[72px] rounded-full border border-fig/25" hint onError={(text) => setError(text ? { at: "photo", text } : null)} />
        <div className="min-w-0 flex-1">
          <h1 className="sr-only">Account</h1>
          <form onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
            <label className="flex min-h-11 cursor-text items-center gap-2">
              <input aria-label="Name" autoComplete="given-name" maxLength={40} value={called} onChange={(e) => setCalled(e.target.value)} onBlur={keepName} className="max-w-full min-w-[2ch] rounded-sm border-0 bg-transparent p-0 text-[28px] leading-9 font-medium tracking-[-0.02em] [field-sizing:content] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink" />
              <Pencil aria-hidden size={16} strokeWidth={1.75} className="shrink-0 text-secondary" />
            </label>
          </form>
          <p className="text-[15px] leading-5 text-secondary [overflow-wrap:anywhere]">{email}</p>
        </div>
      </header>
      {problem("photo")}
      {problem("name")}

      <div className="mt-6">
        <AboutMe state={checkin.state} patch={checkin.patch} bare />
        <p className="mt-2 text-[13px] leading-5 text-secondary">For Claude, when you plan a week. Kept on this phone.</p>
      </div>

      {canInvite && (
        <section aria-labelledby="friends" className="mt-8">
          <h2 id="friends" className="text-[20px] leading-7 font-medium">Invite a friend</h2>
          <form onSubmit={add} noValidate className="mt-3">
            <label htmlFor="friend" className="label">Their email</label>
            <div className="flex gap-2">
              <input id="friend" type="email" inputMode="email" autoCapitalize="none" autoComplete="off" placeholder="name@example.com" className="field min-w-0 flex-1" value={friend} onChange={(e) => { setFriend(e.target.value); setError(null); }} />
              <button type="submit" disabled={busy} className="btn btn-primary shrink-0">Invite</button>
            </div>
            {problem("invite")}
          </form>
          {invited.length > 0 && (
            <ul className="mt-4">
              {invited.map((p) => (
                <li key={p.id} className="flex min-h-14 items-center gap-1 border-b border-rule last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] leading-5 font-medium">{(p.joined && p.name) || p.email}</p>
                    <p className="text-[13px] leading-[18px] text-secondary">{p.joined ? "Joined" : "Hasn’t joined yet"}</p>
                  </div>
                  {!p.joined && (
                    <>
                      <button type="button" onClick={() => share(p.email)} aria-label={`Send the invite to ${p.email}`} className="flex size-11 items-center justify-center rounded-full hover:bg-stone">
                        <Share size={20} strokeWidth={1.75} />
                      </button>
                      <button type="button" onClick={() => takeBackInvite(p.id).catch(() => setError({ at: "invite", text: OFFLINE.error }))} aria-label={`Take back the invite to ${p.email}`} className="-mr-3 flex size-11 items-center justify-center rounded-full hover:bg-stone">
                        <X size={20} strokeWidth={1.75} />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mt-8">
        <button type="button" disabled={busy} onClick={() => go(signOut)} className="btn w-full">Sign out</button>
        {canDelete && !deleting && (
          <button type="button" onClick={() => setDeleting(true)} className="mt-2 min-h-11 w-full text-[15px] leading-5 font-medium text-warn">Delete account</button>
        )}
        {deleting && (
          <div role="group" aria-label="Delete account" className="mt-4 rounded-3xl bg-card p-5">
            <p className="text-[15px] leading-5 font-medium">Delete everything?</p>
            <p className="mt-1 text-[13px] leading-5 text-secondary">Your recipes, plans, lists and photos go for good.</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setDeleting(false)} className="btn flex-1">Keep account</button>
              <button type="button" disabled={busy} onClick={() => go(forgetAndDelete)} className="btn flex-1 border-transparent! bg-warn! text-white">Delete</button>
            </div>
          </div>
        )}
        {problem("leave")}
      </section>

      {toast && (
        <p role="status" className="fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 mx-auto w-fit rounded-btn bg-ink px-4 py-3 text-[15px] leading-5 text-white">{toast}</p>
      )}
    </div>
  );
}
