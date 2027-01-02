"use client";

import { useState } from "react";
import { afterTap, offSay } from "@/lib/plan/dish-say";
import type { DishLook, NoMore } from "@/lib/plan/checkin";
import { localDay } from "@/lib/plan/checkin";
import { latestSaves } from "@/lib/plan/latest-save";
import { PERIOD_COLOR, type Say, type Verdict } from "@/lib/plan/types";
import { MealBody } from "./made-card";
import { SayButtons, saySwipes } from "./say-buttons";
import { SwipeCard } from "./swipe-card";

const GROUPS = [["mute", "Muted"], ["delete", "Deleted"]] as const;
type Now = { say: Say | null; until?: string | null; then?: "again" };
/** What's said about each dish now, and what a tap does. Plan next week shares these with Last week's cards, so the two always agree. */
export type Says = { says(d: NoMore): Now; onSay(d: NoMore, tap: Say): void; /** When the last tap here couldn’t be saved, by `performance.now()`; 0 if it could. */ failed: number };

/** The answers for a page with only the blacklist on it. */
export function useSays(send: (d: NoMore, next: Verdict | null) => Promise<void>): Says {
  const [changed, setChanged] = useState<Record<string, Now>>({});
  const [failed, setFailed] = useState(0);
  const [save] = useState(() => latestSaves<Now>());
  const says = (d: NoMore): Now => changed[d.key] ?? { say: offSay(d), until: d.until, then: d.then };
  const onSay = (d: NoMore, tap: Say) => {
    const was = says(d);
    const low = d.rating !== null && d.rating <= 2;
    const next = afterTap(tap, was.say, { low, today: localDay(new Date()), kept: { reasons: d.reasons, note: d.note, then: was.then } });
    const set = (n: Now) => setChanged((all) => ({ ...all, [d.key]: n }));
    setFailed(0);
    const now: Now = next ? { say: next.verdict === "again" ? "love" : next.until ? "mute" : "delete", until: next.until, then: next.then } : { say: low ? "delete" : null };
    set(now);
    void save(d.key, was, now, () => send(d, next), set).then((ok) => ok || setFailed(performance.now()));
  };
  return { says, onSay, failed };
}

/**
 * The Menu blacklist: every dish Claude is told not to plan, as the same cards as Last week, muted ones first (Ellie, Jan 1:
 * "Those should still look like the cards ... it should just be a list"). One that's changed stays where it is until the list is
 * opened again, so a tap that was a mistake can be taken back.
 */
export function NoMoreList({ dishes, looks = {}, says, onSay: say, failed, onOpen }: Says & {
  dishes: NoMore[];
  looks?: Record<string, DishLook>;
  onOpen?(d: NoMore, look: DishLook): void;
}) {
  const [listed] = useState(dishes);
  // Opening the list again starts it fresh, so an old failure isn’t still there.
  const [opened] = useState(() => performance.now());
  if (!listed.length) return <p className="text-[15px] leading-6 text-secondary">Nothing here. Meals you mute or delete show up here.</p>;
  return (
    <div data-no-more-list>
      {GROUPS.map(([group, heading]) => {
        const these = listed.filter((d) => offSay(d) === group);
        if (!these.length) return null;
        return (
          <section key={group} aria-label={heading} className="mt-5 first:mt-0">
            <h3 className="pb-2 text-[13px] leading-5 text-secondary">{heading}</h3>
            <ul className="flex flex-col gap-2">
              {these.map((d) => {
                const now = says(d);
                const look = looks[d.key];
                return (
                  <li key={d.key}>
                    <SwipeCard
                      clip
                      label={d.title}
                      openLabel={`Open ${d.title}`}
                      color={now.say === "delete" ? "var(--color-card)" : PERIOD_COLOR[look?.period ?? "dinner"]}
                      end={saySwipes(now.say, (s) => say(d, s))}
                      className="p-3"
                      onOpen={onOpen && look ? () => onOpen(d, look) : undefined}
                      foot={<SayButtons title={d.title} now={now.say} says={now.say === null ? "Back on the menu" : undefined} until={now.until} onSay={(s) => say(d, s)} />}
                    >
                      {/* The reasons stay put while she changes her mind, so the buttons don't move under her finger. */}
                      <MealBody off={now.say === "delete"} rate={false} why={d.reasons.join(" · ")} meal={{ title: d.title, period: look?.period ?? "dinner", photoUrl: look?.photoUrl ?? null, imageUrl: look?.imageUrl, recipeId: look?.recipeId, plate: look?.plate, crop: look?.crop, rating: d.rating, note: d.note }} />
                    </SwipeCard>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p role="status" className="text-[13px] leading-5 text-secondary">{failed > opened && <span className="mt-2 block">Couldn’t save that. Try again.</span>}</p>
    </div>
  );
}
