"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, Pencil } from "lucide-react";
import { clsx } from "clsx";
import { AboutMe } from "@/components/week-checkin/about-me";
import { Fold } from "@/components/week-checkin/fold";
import { fieldTitle } from "@/components/week-checkin/styles";
import { useSavedCheckin } from "@/components/week-checkin/use-saved-checkin";
import { PageColorPicker, ProfileFigPicker, ProfilePlate, ProfileTop, nameText, onColor, pickTitle } from "@/components/profile-picture";
import { deleteAccount, saveName, signOut } from "@/lib/auth/actions";
import { forgetOnLeave } from "@/lib/auth/device";
import { TOAST_MS } from "@/lib/toast";
import { InviteCard, type Invited } from "./invite-card";
import { OFFLINE } from "./offline";

type Place = "fig" | "plate" | "page" | "name" | "leave";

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

/** Edit profile: her fig, name and About me, and the account itself when there is one. */
export function Account({ name, signedIn }: { name: string; signedIn: SignedIn | null }) {
  const router = useRouter();
  const [called, setCalled] = useState(name);
  // One for each place, so putting one thing right doesn't hide that another failed.
  const [errors, setErrors] = useState<Partial<Record<Place, string | null>>>({});
  const problemAt = (at: Place, text: string | null) => setErrors((e) => ({ ...e, [at]: text }));
  const checkin = useSavedCheckin();
  const [toast, setToast] = useState<string | null>(null);
  const [figOpen, setFigOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saved = useRef(name);
  /** The name last sent, saved or on its way. */
  const aim = useRef(name);
  /** One that couldn't be saved, so Back tries only once. */
  const refused = useRef<string | null>(null);
  const saving = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  const sendName = async (next: string) => {
    aim.current = next;
    const { error: text } = await saveName(next).catch(() => OFFLINE);
    if (text) {
      // Typing it again, or leaving, tries once more.
      if (aim.current === next) aim.current = saved.current;
      refused.current = next;
      problemAt("name", text);
      return false;
    }
    saved.current = next;
    if (aim.current !== next) return true; // changed again since
    refused.current = null;
    problemAt("name", null);
    setToast("Name saved");
    return true;
  };
  const keepName = () => {
    const next = called.trim();
    if (next === aim.current) return setCalled(next);
    const sent = sendName(next);
    saving.current = sent;
    void sent.finally(() => {
      if (saving.current === sent) saving.current = null;
    });
  };
  /* A swipe back or the browser's Back leaves without a tap elsewhere, so the name is saved on the way out. */
  const typed = useRef(name);
  useEffect(() => {
    typed.current = called.trim();
  }, [called]);
  useEffect(
    () => () => {
      if (typed.current !== aim.current) void saveName(typed.current).catch(() => OFFLINE);
    },
    [],
  );

  const go = async (work: () => Promise<{ error?: string } | void>) => {
    setBusy(true);
    const text = await leave(work);
    if (!text) return;
    setBusy(false);
    problemAt("leave", text);
  };

  const problem = (at: Place) => errors[at] && <p role="alert" className="mt-2 text-[13px] leading-5 text-warn">{errors[at]}</p>;

  return (
    <div className="mx-auto max-w-md">
      <ProfileTop
        back={
          <Link
            href="/profile"
            aria-label="Back to your profile"
            // Tapping this straight from the name is what saves it, so the profile waits to show the new one.
            onClick={async (e) => {
              if (called.trim() !== aim.current && called.trim() !== refused.current) keepName();
              if (!saving.current) return;
              e.preventDefault();
              if (await saving.current) router.push("/profile");
            }}
            className={clsx("icon-btn", onColor)}
          >
            <ChevronLeft size={20} strokeWidth={1.75} />
          </Link>
        }
      >
        <h1 className="sr-only">Edit profile</h1>
        <form onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
          <label className="flex min-h-11 cursor-text items-center gap-2">
            <input aria-label="Name" autoComplete="name" placeholder="Your name" maxLength={40} value={called} onChange={(e) => setCalled(e.target.value)} onBlur={keepName} className={clsx("max-w-full min-w-[2ch] rounded-sm border-0 bg-transparent p-0 [field-sizing:content] placeholder:text-fig focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink", nameText)} />
            <Pencil aria-hidden size={16} strokeWidth={1.75} className="shrink-0 text-fig" />
          </label>
        </form>
        {signedIn && <p className="text-[13px] leading-[18px] text-fig [overflow-wrap:anywhere]">{signedIn.email}</p>}
      </ProfileTop>
      {problem("name")}

      {/* Ellie, Dec 28: "your fig settings should be collapsable ... or like separated at the very least". Closed to start: the fig above already shows what's picked. */}
      <section aria-labelledby="your-fig" className="mt-5 rounded-[24px] bg-card px-5">
        <h2 id="your-fig">
          <button type="button" aria-expanded={figOpen} aria-controls="fig-panel" onClick={() => setFigOpen((o) => !o)} className="flex w-full items-center justify-between gap-4 rounded-xl py-4 text-left focus-visible:outline-2 focus-visible:outline-ink">
            <span className="min-w-0">
              <span className={clsx("block", fieldTitle)}>Your fig</span>{" "}
              <span className="mt-0.5 block text-[13px] leading-5 text-secondary">Colors, plate and page color</span>
            </span>
            <ChevronDown aria-hidden size={20} strokeWidth={1.75} className={clsx("shrink-0 text-secondary transition-transform duration-300 motion-reduce:transition-none", figOpen && "rotate-180")} />
          </button>
        </h2>
        {/* With the fold's own 4px, the rows of colours run to the edges of the card. */}
        <div className="-mx-4">
          <Fold id="fig-panel" open={figOpen}>
            <div className="flex flex-col gap-2 px-4 pb-4">
              <ProfileFigPicker onError={(text) => problemAt("fig", text)} />
              {problem("fig")}
              <div>
                <h3 className={pickTitle}>Plate</h3>
                <ProfilePlate onError={(text) => problemAt("plate", text)} />
                {problem("plate")}
              </div>
              <div>
                <PageColorPicker titleId="page-color" onError={(text) => problemAt("page", text)} />
                {problem("page")}
              </div>
            </div>
          </Fold>
        </div>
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
