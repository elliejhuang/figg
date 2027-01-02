"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, Pencil } from "lucide-react";
import { clsx } from "clsx";
import { AboutMe } from "@/components/week-checkin/about-me";
import { Fold } from "@/components/week-checkin/fold";
import { useSays } from "@/components/week-checkin/no-more-list";
import { fieldTitle } from "@/components/week-checkin/styles";
import { useSavedCheckin } from "@/components/week-checkin/use-saved-checkin";
import { PageColorPicker, ProfileFigPicker, ProfilePlate, ProfileTop, nameText, onColor, pickTitle } from "@/components/profile-picture";
import { deleteAccount, saveName, signOut } from "@/lib/auth/actions";
import { judgeDishListed } from "@/lib/plan/actions";
import type { DishLook, NoMore } from "@/lib/plan/checkin";
import { forgetOnLeave } from "@/lib/auth/device";
import { TOAST_MS } from "@/lib/toast";
import { NAME_BOX, sendNameOnTheWayOut, takeTypedEarly } from "@/lib/typed-early";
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

/** Still one name, however many lines it takes. */
const oneLine = (text: string) => text.replace(/[\r\n]+/g, " ");

/** How long after the last letter the name is saved. */
const PAUSE_MS = 600;

type SignedIn = { email: string; canInvite: boolean; canDelete: boolean; invited: Invited[] };

/** Edit profile: her fig, name and About me, and the account itself when there is one. */
export function Account({ name, signedIn, noMore, looks }: { name: string; signedIn: SignedIn | null; /** The Menu blacklist. */ noMore: NoMore[]; looks: Record<string, DishLook> }) {
  const router = useRouter();
  const [called, setCalled] = useState(name);
  // One for each place, so putting one thing right doesn't hide that another failed.
  const [errors, setErrors] = useState<Partial<Record<Place, string | null>>>({});
  const problemAt = (at: Place, text: string | null) => setErrors((e) => ({ ...e, [at]: text }));
  const checkin = useSavedCheckin();
  const said = useSays(async (d, next) => {
    await judgeDishListed(d.title, next);
    router.refresh();
  });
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
  /** Saved while still being typed, so "Name saved" waits until it's finished. */
  const untold = useRef(false);
  const nameBox = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);

  const sendName = async (next: string, paused: boolean) => {
    aim.current = next;
    const { error: text } = await saveName(next).catch(() => OFFLINE);
    // Nothing is said in the middle of typing. Finishing it says so, or tries again.
    const typing = paused && document.activeElement === nameBox.current;
    if (text) {
      // Typing it again, or leaving, tries once more.
      if (aim.current === next) aim.current = saved.current;
      refused.current = next;
      if (!typing) problemAt("name", text);
      return false;
    }
    saved.current = next;
    if (aim.current !== next) return true; // changed again since
    refused.current = null;
    problemAt("name", null);
    untold.current = typing;
    if (!typing) setToast("Name saved");
    return true;
  };
  const keepName = (text = called, paused = false) => {
    const next = text.trim();
    if (paused && (!next || next === aim.current || next === refused.current)) return;
    if (next === aim.current) {
      if (untold.current) setToast("Name saved");
      untold.current = false;
      return setCalled(next);
    }
    const sent = sendName(next, paused);
    saving.current = sent;
    void sent.finally(() => {
      if (saving.current === sent) saving.current = null;
    });
  };
  /* The page can be seen and typed in before it wakes up. A name typed by then stays, and one already finished is saved. */
  useLayoutEffect(() => {
    const early = takeTypedEarly(nameBox.current);
    if (early === undefined || oneLine(early) === name) return;
    setCalled(oneLine(early));
    if (document.activeElement !== nameBox.current) keepName(oneLine(early));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the page wakes
  }, []);
  /* Saved at each pause, while the page is still here to do it. The two ways out below are for what's typed after the last one. */
  useEffect(() => {
    const t = setTimeout(() => keepName(called, true), PAUSE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the name changes
  }, [called]);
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
  // After a reload, Back closes the whole page instead, and so does closing the app. Anything not known to be saved is sent:
  // one still waiting behind an earlier save never leaves a page that's gone, and an earlier one mustn't win over it.
  useEffect(() => {
    const closing = () => {
      if (typed.current && (typed.current !== saved.current || saving.current)) sendNameOnTheWayOut(typed.current);
    };
    window.addEventListener("pagehide", closing);
    return () => window.removeEventListener("pagehide", closing);
  }, []);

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
              // Not every tap takes the box's focus, and nothing is said about a failed save until it's left.
              nameBox.current?.blur();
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
        {/* A long name goes onto more lines. The unseen copy of it sets the height, and the pencil follows its last letter. */}
        <label className={clsx("flex min-h-11 cursor-text items-center", nameText)}>
          <span className="relative w-full">
            <span aria-hidden className="block pr-3 whitespace-pre-wrap [overflow-wrap:anywhere]">
              <span className="invisible">{called || "Your name"}</span>
              <span className="relative inline-block w-0">
                <Pencil size={16} strokeWidth={1.75} className="absolute bottom-0 left-1.5 text-fig" />
              </span>
            </span>
            <textarea
              ref={nameBox}
              id={NAME_BOX}
              aria-label="Name"
              autoComplete="name"
              placeholder="Your name"
              maxLength={40}
              rows={1}
              value={called}
              // Return finishes it, and a pasted line break is a space.
              onChange={(e) => setCalled(oneLine(e.target.value))}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                e.currentTarget.blur();
              }}
              onBlur={() => keepName()}
              enterKeyHint="done"
              className="absolute inset-0 size-full resize-none overflow-hidden rounded-sm border-0 bg-transparent p-0 pr-3 [overflow-wrap:anywhere] placeholder:text-fig focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
            />
          </span>
        </label>
        {signedIn && <p className="text-[13px] leading-[18px] text-fig [overflow-wrap:anywhere]">{signedIn.email}</p>}
      </ProfileTop>
      {problem("name")}

      {/* Ellie, Dec 28: "your fig settings should be collapsable ... or like separated at the very least". Closed to start: the fig above already shows what's picked. */}
      <section aria-labelledby="your-fig" className="mt-5 rounded-[24px] bg-card px-5">
        <h2 id="your-fig">
          <button type="button" aria-expanded={figOpen} aria-controls="fig-panel" onClick={() => setFigOpen((o) => !o)} className="flex w-full items-center justify-between gap-4 rounded-btn py-4 text-left focus-visible:outline-2 focus-visible:outline-ink">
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

      {/* Ellie, Dec 28: "this section needs a label, and then Claude uses to plan your week can be the subtext for it". Plan next week calls it the same. */}
      <section aria-labelledby="about-me" className="mt-7">
        <h2 id="about-me" className="text-[20px] leading-7 font-medium">About me</h2>
        <p className="mt-0.5 mb-2 text-[13px] leading-5 text-secondary">Claude uses this to plan your week. Only you can see this, and it’s kept on this phone.</p>
        <AboutMe state={checkin.state} patch={checkin.patch} bare noMore={{ dishes: noMore, looks, ...said }} />
      </section>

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
