"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Pencil } from "lucide-react";
import { AboutMe } from "@/components/week-checkin/about-me";
import { useSavedCheckin } from "@/components/week-checkin/use-saved-checkin";
import { ProfilePhoto } from "@/components/profile-photo";
import { deleteAccount, saveName, signOut } from "@/lib/auth/actions";
import { forgetOnLeave } from "@/lib/auth/device";
import { TOAST_MS } from "@/lib/toast";
import { InviteCard } from "./invite-card";
import { InviteSheet, type Invited } from "./invite-sheet";
import { OFFLINE } from "./offline";

type Place = "photo" | "name" | "leave";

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
  const [inviting, setInviting] = useState(false);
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
      <div className="flex items-center justify-between">
        <Link href="/profile" aria-label="Back to your meals" className="icon-btn">
          <ChevronLeft size={20} strokeWidth={1.75} />
        </Link>
        {/* Up here, away from inviting (Ellie, Dec 27, asked whether the two belong together). */}
        <button type="button" disabled={busy} onClick={() => go(signOut)} className="min-h-11 px-1 text-[15px] leading-5 font-medium text-secondary">Sign out</button>
      </div>
      {!deleting && problem("leave")}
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

      <div className="mt-4">
        <AboutMe state={checkin.state} patch={checkin.patch} bare />
        <p className="mt-2 text-[13px] leading-5 text-secondary">For Claude, when you plan a week. Kept on this phone.</p>
      </div>

      {canInvite && <InviteCard onInvite={() => setInviting(true)} />}

      {canDelete && !deleting && (
        <button type="button" onClick={() => setDeleting(true)} className="mt-6 min-h-11 w-full text-[15px] leading-5 font-medium text-warn">Delete account</button>
      )}
      {deleting && (
        <div role="group" aria-label="Delete account" className="mt-6 rounded-3xl bg-card p-5">
          <p className="text-[15px] leading-5 font-medium">Delete everything?</p>
          <p className="mt-1 text-[13px] leading-5 text-secondary">Your recipes, plans, lists and photos go for good.</p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => setDeleting(false)} className="btn flex-1">Keep account</button>
            <button type="button" disabled={busy} onClick={() => go(forgetAndDelete)} className="btn flex-1 border-transparent! bg-warn! text-white">Delete</button>
          </div>
          {problem("leave")}
        </div>
      )}

      {inviting && <InviteSheet invited={invited} onToast={setToast} onClose={() => setInviting(false)} />}
      {toast && (
        <p role="status" className="fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit rounded-btn bg-ink px-4 py-3 text-[15px] leading-5 text-white">{toast}</p>
      )}
    </div>
  );
}
