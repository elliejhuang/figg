"use client";

/**
 * Back from Claude (Ellie, Dec 27: "can u detect when u copy the Claude prompt and then leave the app?"). Once she has
 * copied for Claude, left and come back, a small card offers to paste the reply, on Plan next week or on Plan, where the
 * iPhone app starts if iOS closed it meanwhile. One tap reads the clipboard and the week opens with Add to plan in sight.
 *
 * This part is on every page, so it only watches. The card, and all it needs to read a week, load once there's a reason to:
 * in here they slowed the first tap on Plan.
 *
 * It can't paste by itself: iOS only lets a page read the clipboard during a tap, and then asks with its own Paste bubble.
 */
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { backFromTrip, leaveOnTrip, tripStore } from "@/lib/plan/claude-trip";

const Card = dynamic(() => import("./claude-return-card").then((m) => m.ClaudeReturnCard), { ssr: false });

export function ClaudeReturn() {
  const pathname = usePathname();
  const recipes = useSearchParams().get("view") === "recipes";
  const [back, setBack] = useState(false);

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "hidden") leaveOnTrip(tripStore(), Date.now());
      else setBack(backFromTrip(tripStore(), Date.now()));
    };
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
    // Again on each page, since a copy or a paste may have happened since.
  }, [pathname]);

  const plan = pathname === "/" && !recipes;
  if (!back || !(plan || pathname === "/plan/import")) return null;
  return <Card plan={plan} onDone={() => setBack(false)} />;
}
