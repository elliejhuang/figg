"use client";

import { Ban, BellOff, Heart } from "lucide-react";
import { clsx } from "clsx";
import { sayLabel } from "@/lib/plan/dish-say";
import type { Say } from "@/lib/plan/types";
import type { SwipeAction } from "./swipe-card";

const SAYS = [
  { say: "love", label: "Love", name: (t: string) => `Love ${t}`, Icon: Heart, cls: "bg-blush text-ink" },
  { say: "mute", label: "Mute", name: (t: string) => `Mute ${t} for a while`, Icon: BellOff, cls: "bg-[#d1d1d6] text-ink" },
  { say: "delete", label: "Delete", name: (t: string) => `Delete ${t} forever`, Icon: Ban, cls: "bg-[#c9302c] text-white" },
] as const;

/** The same three, for a swipe. They don't show what's lit, so each only ever says what's on it: Delete on a deleted one changes nothing. */
export const saySwipes = (now: Say | null, onSay: (say: Say) => void): SwipeAction[] => SAYS.map(({ say, label, Icon, cls }) => ({ label, cls, icon: <Icon aria-hidden size={20} strokeWidth={1.75} />, onPress: () => void (say !== now && onSay(say)) }));

/**
 * Whether Claude should plan a dish again (Ellie, Jan 1: "I like the small buttons, but there should be a heart, the mute, and
 * then the cancel"). One can be lit; tapping it again turns it off. What it means is beside them in words.
 */
export function SayButtons({ title, now, until, says, onSay }: { title: string; now: Say | null; until?: string | null; /** Words of its own instead. */ says?: string; onSay(say: Say): void }) {
  return (
    // As wide as the card, with the words under the title: past the plate and its gap, except on phones, where they need the room. Only the buttons stop a tap from opening the card.
    <div role="group" aria-label={`Plan ${title} again?`} className="pointer-events-none relative z-10 -mt-2 -mr-1 -mb-1 flex w-full items-center gap-1 pl-[76px] max-[479px]:pl-0">
      <span data-says className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-5 font-medium text-fig [overflow-wrap:anywhere]">{says ?? sayLabel(now, until)}</span>
      {SAYS.map(({ say, name, Icon }) => (
        <button
          key={say}
          type="button"
          aria-pressed={say === now}
          aria-label={name(title)}
          onClick={() => onSay(say)}
          className="group pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full text-fig focus-visible:outline-2 focus-visible:outline-ink"
        >
          <span className={clsx("grid size-9 place-items-center rounded-full transition-colors duration-150", say === now ? "bg-fig text-white" : "group-hover:bg-fig/10")}>
            <Icon aria-hidden size={18} strokeWidth={1.75} fill={say === "love" && say === now ? "currentColor" : "none"} />
          </span>
        </button>
      ))}
    </div>
  );
}
