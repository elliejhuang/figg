"use client";

import { Suspense, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import { useSlidingPill } from "@/lib/motion/use-sliding-pill";
import { FoodIcon } from "./food-icons";
import { GLAZE } from "./plate";

const SHOWN = ["/", "/deck-preview", "/groceries", "/groceries/preview", "/friends"];

function Tabs({ friends }: { friends: boolean }) {
  const pathname = usePathname();
  const recipes = useSearchParams().get("view") === "recipes";
  const preview = pathname.endsWith("preview");
  const groceries = pathname.startsWith("/groceries");
  const current = groceries ? "groceries" : pathname === "/friends" ? "friends" : recipes && pathname === "/" ? "recipes" : "plan";
  const track = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLSpanElement>(null);
  useSlidingPill(track, slider, current);
  if (!SHOWN.includes(pathname)) return null;

  const tabs = [
    { id: "plan" as const, label: "Plan", href: preview ? "/deck-preview" : "/" },
    { id: "recipes" as const, label: "Recipes", href: "/?view=recipes" },
    { id: "groceries" as const, label: "Groceries", href: preview ? "/groceries/preview" : "/groceries?list=week" },
    ...(friends ? [{ id: "friends" as const, label: "Friends", href: "/friends" }] : []),
  ];

  return (
    <nav
      aria-label="Primary"
      data-tab-bar
      className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-30"
    >
      {/* Feedback r1b: a fig-purple island (inset 16px, 32px radius, soft shadow + top highlight); the active tab is a white pill. Voice mode opens from a meal's card, not from here (Ellie, Dec 26). */}
      <div className="mx-auto max-w-md px-4">
        <div ref={track} className="pointer-events-auto relative isolate flex h-[72px] items-center gap-1 rounded-[32px] bg-fig p-1.5 shadow-[0_10px_30px_rgba(93,59,102,0.35),inset_0_1px_0_rgba(255,255,255,0.18)]">
          <span ref={slider} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />
          {tabs.map(({ id, label, href }) => {
            const on = id === current;
            return (
              <Link
                key={id}
                href={href}
                data-pill={id}
                aria-current={on ? "page" : undefined}
                className={clsx(
                  "relative flex h-15 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] leading-3 font-medium focus-visible:outline-white",
                  on ? "bg-white text-ink" : "text-white/90 hover:bg-white/10",
                )}
              >
                {/* On a little plate, as the meals are on their cards (Ellie, Dec 30, picked it from mockups in Paper). Smaller on a narrow phone, so the word clears the pill's round corners. */}
                <span data-tab-plate className={clsx("flex size-9 shrink-0 max-[359px]:size-7 items-center justify-center rounded-full", on && "bg-honey")} style={on ? undefined : { backgroundColor: GLAZE }}>
                  <FoodIcon name={id} size={25} className="max-[359px]:size-5" />
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

/** Floating tab pill: Plan | Recipes | Groceries, and Friends for someone signed in. */
export function BottomNav({ friends = false }: { friends?: boolean }) {
  return (
    <Suspense>
      <Tabs friends={friends} />
    </Suspense>
  );
}
