import Link from "next/link";
import { Plus } from "lucide-react";
import { Rim } from "@/components/plate";

export const PLAN_NEXT_WEEK = "/plan/import";

/** An empty plate with a plus on it: next week, waiting to be filled. Fills its round, positioned box. */
export function PlanPlate({ plus }: { plus: number }) {
  return (
    <>
      <Rim name="slices" />
      <Plus size={plus} strokeWidth={2.25} aria-hidden className="relative text-fig" />
    </>
  );
}

/**
 * On the plan's last day the small plate at the top of Plan becomes this bigger button (Ellie, Dec 27: "as you get to the
 * last day left in your plan", one plate and a "little reminder text"). `over`: the last day has gone by too.
 */
export function PlanReminder({ over }: { over: boolean }) {
  return (
    <Link href={PLAN_NEXT_WEEK} data-plan-reminder className="relative mt-10 mb-5 block rounded-[24px] bg-fig px-5 pt-14 pb-4 text-center text-white">
      <span className="absolute -top-10 left-1/2 -ml-11 flex size-[88px] items-center justify-center rounded-full">
        <PlanPlate plus={28} />
      </span>
      <span className="block text-[17px] leading-6 font-medium tracking-[-0.01em]">{over ? "Your week is over" : "Your week is almost over"}</span>
      <span className="block text-[14px] leading-5 text-white/85">Let&rsquo;s make next week delicious</span>
      <span className="sr-only">Plan next week</span>
    </Link>
  );
}
