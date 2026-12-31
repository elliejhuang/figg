"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { clsx } from "clsx";
import { FoodIcon } from "@/components/food-icons";
import { PLAN_NEXT_WEEK, PlanPlate } from "@/components/deck/plan-next-week";
import { Rim } from "@/components/plate";
import { PageColorPicker, ProfileFigPicker, ProfilePlate, WelcomeTop, pickTitle } from "@/components/profile-picture";
import { AboutMe } from "@/components/week-checkin/about-me";
import { useSavedCheckin } from "@/components/week-checkin/use-saved-checkin";

type Step = "fig" | "first" | "about";

/** At the foot of the screen whatever is above it, so the way on is always in sight. */
const Foot = ({ children }: { children: ReactNode }) => (
  <div className="sticky bottom-0 z-10 -mx-5 mt-auto bg-white px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
);

/** One of the two ways to start: a card with a plate on it. */
function Choice({ plate, title, hint, dark, onClick }: { plate: ReactNode; title: string; hint: string; dark?: boolean; onClick(): void }) {
  return (
    <button type="button" onClick={onClick} className={clsx("flex w-full items-center gap-4 rounded-[24px] p-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink max-[359px]:p-4", dark ? "bg-fig text-white hover:opacity-95" : "bg-honey text-ink hover:brightness-[0.98]")}>
      <span aria-hidden className="relative isolate flex size-22 shrink-0 items-center justify-center rounded-full max-[359px]:size-18">{plate}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[20px] leading-7 font-medium tracking-[-0.01em]">{title}</span>
        <span className={clsx("mt-0.5 block text-[14px] leading-5", dark ? "text-white/85" : "text-fig")}>{hint}</span>
      </span>
    </button>
  );
}

/**
 * A new person's first few taps (Ellie, Dec 31, picked it from pictures): their fig, with everything Edit profile can change
 * about it; then what they came for. Only someone who wants a plan is asked about food and goals.
 */
export function Welcome({ name }: { name: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("fig");
  const [error, setError] = useState<string | null>(null);
  const checkin = useSavedCheckin();
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const go = (to: Step) => {
    moved.current = true;
    setStep(to);
  };
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  const top = "text-[28px] leading-9 font-medium tracking-[-0.02em] outline-none";
  const quiet = "min-h-11 rounded-btn px-2 text-[15px] leading-5 font-medium text-fig hover:text-ink focus-visible:outline-ink";
  const back = (to: Step) => (
    <button type="button" onClick={() => go(to)} aria-label="Back" className="icon-btn">
      <ChevronLeft size={20} strokeWidth={1.75} />
    </button>
  );
  // The page's own space at the bottom is for the tab bar, which isn't here.
  const page = "mx-auto -mb-(--page-bottom) flex min-h-[calc(100svh-env(safe-area-inset-top)-1.25rem)] max-w-md flex-col sm:min-h-[calc(100svh-2rem)]";

  if (step === "fig") {
    return (
      <div className={page}>
        <WelcomeTop>
          <div className="-mr-2 flex justify-end">
            <button type="button" onClick={() => go("first")} className={quiet}>Skip</button>
          </div>
          <h1 ref={heading} tabIndex={-1} className={clsx(top, "text-balance [overflow-wrap:anywhere]")}>{name ? `Hi ${name}, pick your fig` : "Hi, pick your fig"}</h1>
          <p className="mt-1 text-[15px] leading-5 text-fig">It’s your picture in Friends</p>
        </WelcomeTop>
        <div className="flex flex-col gap-3 pt-4 pb-3">
          <ProfileFigPicker onError={setError} />
          <div>
            <h2 className={pickTitle}>Plate</h2>
            <ProfilePlate onError={setError} />
          </div>
          <div>
            <PageColorPicker titleId="page-color" onError={setError} />
          </div>
          {error && <p role="alert" className="text-[13px] leading-5 text-warn">{error}</p>}
        </div>
        <Foot>
          <button type="button" onClick={() => go("first")} className="btn btn-primary w-full">That’s me</button>
        </Foot>
      </div>
    );
  }

  if (step === "first") {
    return (
      <div className={page}>
        <div>{back("fig")}</div>
        <div className="my-auto py-6">
          <h1 ref={heading} tabIndex={-1} className={clsx(top, "text-balance")}>What do you want to do first?</h1>
          <div className="mt-6 flex flex-col gap-3">
            <Choice
              plate={<><Rim name="cherries" /><FoodIcon name="recipes" size={36} className="relative" /></>}
              title="Save my recipes"
              hint="Keep the ones you make in one place"
              onClick={() => router.push("/?view=recipes&add=1")}
            />
            <Choice dark plate={<PlanPlate icon={28} />} title="Plan my week" hint="Claude plans it, you cook it" onClick={() => go("about")} />
          </div>
          <p className="mt-5 text-[14px] leading-5 text-secondary">You can do the other one any time.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={page}>
      <div>{back("first")}</div>
      <h1 ref={heading} tabIndex={-1} className={clsx(top, "mt-4")}>A little about you</h1>
      <p className="mt-1 mb-2 text-[15px] leading-5 text-secondary">Claude plans around it. Only you can see this.</p>
      <AboutMe state={checkin.state} patch={checkin.patch} bare brief />
      <div className="h-6" />
      <Foot>
        <button type="button" onClick={() => router.push(PLAN_NEXT_WEEK)} className="btn btn-primary w-full">Plan my first week</button>
      </Foot>
    </div>
  );
}
