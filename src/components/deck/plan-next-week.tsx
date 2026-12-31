import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { Rim } from "@/components/plate";

export const PLAN_NEXT_WEEK = "/plan/import";

/** An empty plate with a calendar on it: next week, waiting to be filled (Ellie, Dec 30: a plus was "a little bit confusing"). Fills its round, positioned box. */
export function PlanPlate({ icon }: { icon: number }) {
  return (
    <>
      <Rim name="slices" />
      <CalendarDays size={icon} strokeWidth={2} aria-hidden className="relative text-fig" />
    </>
  );
}

const SAYS = {
  ending: ["Your week is almost over", "Let’s make next week delicious"],
  over: ["Your week is over", "Let’s make next week delicious"],
  /** Everything in it is made or skipped. */
  done: ["Ready for next week?", "Let’s make it delicious"],
  /** There has never been one. */
  first: ["Let’s plan your first week", "Tell Claude what you like to eat"],
} as const;

/**
 * On the plan's last day the small plate at the top of Plan becomes this bigger button (Ellie, Dec 27: "as you get to the
 * last day left in your plan", one plate and a "little reminder text"). It asks when there's no plan to show, too (Dec 30).
 */
export function PlanReminder({ when }: { when: keyof typeof SAYS }) {
  const [title, hint] = SAYS[when];
  return (
    <Link href={PLAN_NEXT_WEEK} data-plan-reminder className="relative mt-10 mb-5 block rounded-[24px] bg-fig px-5 pt-14 pb-4 text-center text-white">
      <span className="absolute -top-10 left-1/2 -ml-11 flex size-[88px] items-center justify-center rounded-full">
        <PlanPlate icon={28} />
      </span>
      <span className="block text-[17px] leading-6 font-medium tracking-[-0.01em]">{title}</span>
      <span className="block text-[14px] leading-5 text-white/85">{hint}</span>
      <span className="sr-only">Plan next week</span>
    </Link>
  );
}

/** What Plan says when it has no meals to show: on the page itself, not in a card (Ellie, Dec 30: "it should just be in the background, that text"). */
export function NoMeals({ title, children }: { title: string; children: string }) {
  return (
    <div className="px-6 py-14 text-center">
      <h2 className="text-[20px] leading-7 font-medium text-ink">{title}</h2>
      <p className="mx-auto mt-1 max-w-[19rem] text-[15px] leading-6 text-secondary">{children}</p>
    </div>
  );
}
