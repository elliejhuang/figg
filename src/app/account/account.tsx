"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Pencil } from "lucide-react";
import { AboutMe } from "@/components/week-checkin/about-me";
import { fieldTitle } from "@/components/week-checkin/styles";
import { useSavedCheckin } from "@/components/week-checkin/use-saved-checkin";
import { ProfilePhoto, ProfilePlate } from "@/components/profile-photo";
import { deleteAccount, saveName, signOut } from "@/lib/auth/actions";
import { forgetOnLeave } from "@/lib/auth/device";
import { TOAST_MS } from "@/lib/toast";
import { InviteCard, type Invited } from "./invite-card";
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

type SignedIn = { email: string; canInvite: boolean; canDelete: boolean; invited: Invited[] };

/** Edit profile: her photo, name and About me, and the account itself when there is one. */
export function Account({ name, signedIn }: { name: string; signedIn: SignedIn | null }) {
  const router = useRouter();
  const [called, setCalled] = useState(name);
  const [error, setError] = useState<{ at: Place; text: string } | null>(null);
  const checkin = useSavedCheckin();
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saved = useRef(name);
  const saving = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  /** Whether it's saved. */
  const sendName = async () => {
    const { error: text } = await saveName(called).catch(() => OFFLINE);
    if (text) {
      setError({ at: "name", text });
      return false;
    }
    saved.current = called.trim();
    setError(null);
    setToast("Name saved");
    return true;
  };
  const keepName = () => {
    if (called.trim() === saved.current) return setCalled(saved.current);
    const sent = sendName();
    saving.current = sent;
    void sent.finally(() => {
      if (saving.current === sent) saving.current = null;
    });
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
      <Link
        href="/profile"
        aria-label="Back to your profile"
        // Tapping this straight from the name is what saves it, so the profile waits to show the new one.
        onClick={async (e) => {
          if (!saving.current) return;
          e.preventDefault();
          if (await saving.current) router.push("/profile");
        }}
        className="icon-btn"
      >
        <ChevronLeft size={20} strokeWidth={1.75} />
      </Link>
      <header className="mt-4 flex items-center gap-4">
        <ProfilePhoto className="size-[72px] rounded-full border border-fig/25" hint onError={(text) => setError(text ? { at: "photo", text } : null)} />
        <div className="min-w-0 flex-1">
          <h1 className="sr-only">Edit profile</h1>
          <form onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
            <label className="flex min-h-11 cursor-text items-center gap-2">
              <input aria-label="Name" autoComplete="name" placeholder="Your name" maxLength={40} value={called} onChange={(e) => setCalled(e.target.value)} onBlur={keepName} className="max-w-full min-w-[2ch] rounded-sm border-0 bg-transparent p-0 text-[28px] leading-9 font-medium tracking-[-0.02em] [field-sizing:content] placeholder:text-secondary focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink" />
              <Pencil aria-hidden size={16} strokeWidth={1.75} className="shrink-0 text-secondary" />
            </label>
          </form>
          {signedIn && <p className="text-[15px] leading-5 text-secondary [overflow-wrap:anywhere]">{signedIn.email}</p>}
        </div>
      </header>
      {problem("photo")}
      {problem("name")}

      <section aria-labelledby="your-plate" className="mt-6">
        <h2 id="your-plate" className={fieldTitle}>Your plate</h2>
        <div className="mt-1"><ProfilePlate onError={(text) => setError(text ? { at: "photo", text } : null)} /></div>
      </section>

      <div className="mt-6">
        {/* Above the fields, so it's plainly about all of them. */}
        <p className="mb-2 text-[13px] leading-5 text-secondary">Claude uses this to plan your week. Kept on this phone.</p>
        <AboutMe state={checkin.state} patch={checkin.patch} bare />
      </div>

      {signedIn?.canInvite && <InviteCard invited={signedIn.invited} onToast={setToast} />}

      {signedIn && <button type="button" disabled={busy} onClick={() => go(signOut)} className="btn mt-6 w-full">Sign out</button>}
      {!deleting && problem("leave")}
      {signedIn?.canDelete && !deleting && (
        <button type="button" onClick={() => setDeleting(true)} className="mt-2 min-h-11 w-full text-[15px] leading-5 font-medium text-warn">Delete account</button>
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

      {toast && (
        <p role="status" className="fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit rounded-btn bg-ink px-4 py-3 text-[15px] leading-5 text-white">{toast}</p>
      )}
    </div>
  );
}
