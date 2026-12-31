"use client";

import Link from "next/link";
import { PLAN_NEXT_WEEK, PlanPlate } from "./plan-next-week";
import { Plus } from "lucide-react";
import { ProfileLink } from "../profile-picture";

const base = "inline-flex min-h-11 items-center gap-1.5 rounded-btn px-3.5 text-[13px] leading-5 font-medium";
const pill = `${base} bg-black/[0.05] text-ink hover:bg-black/[0.09]`;

const ACTIONS = {
  import: { href: PLAN_NEXT_WEEK, label: "Plan next week", Icon: null },
  add: { href: "/recipes/new", label: "Add recipe", Icon: Plus },
} as const;

/** Title on the left; one action on the right, and on Plan the way to her profile. Feedback r5: Undo lives only in the message after an action. */
export function TopBar({
  title,
  action,
  reminding = false,
}: {
  /** Feedback r1: optional; omit it when the page brings its own h1. */
  title?: string;
  action?: keyof typeof ACTIONS;
  /** The bigger last-day button is showing below, so the small one isn't needed. */
  reminding?: boolean;
}) {
  const a = action && !reminding ? ACTIONS[action] : null;
  return (
    <header className="mb-4 flex items-center justify-between gap-2">
      {title ? <h1 className="min-w-0 text-[28px] leading-9 font-medium tracking-[-0.02em] text-ink">{title}</h1> : <span />}
      <div className="flex shrink-0 items-center gap-2">
        {a && (
          // Plan next week is a plate with a calendar (Ellie, Dec 27: the words felt "really long", "just do it in like one icon").
          <Link href={a.href} aria-label={a.Icon ? undefined : a.label} className={a.Icon ? pill : "relative inline-flex size-11 items-center justify-center rounded-full"}>
            {a.Icon ? <a.Icon size={16} strokeWidth={1.75} aria-hidden /> : <PlanPlate icon={20} />}
            {a.Icon && a.label}
          </Link>
        )}
        {action === "import" && <ProfileLink />}
      </div>
    </header>
  );
}
