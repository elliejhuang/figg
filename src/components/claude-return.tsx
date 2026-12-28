"use client";

/**
 * Back from Claude (Ellie, Dec 27: "can u detect when u copy the Claude prompt and then leave the app?"). Once she has
 * copied for Claude, left and come back, a purple sheet has the box to paste into (Ellie, Dec 28), on Plan next week or on Plan, where
 * the iPhone app starts if iOS closed it meanwhile. One tap reads the clipboard and the week opens with Add to plan in sight.
 *
 * This part is on every page, so it only watches. The sheet, and all it needs to read a week, load once there's a reason to:
 * in here they slowed the first tap on Plan.
 *
 * It can't paste by itself: iOS only lets a page read the clipboard during a tap, and then asks with its own Paste bubble.
 */
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { backFromTrip, leaveOnTrip, tripStore } from "@/lib/plan/claude-trip";

const Sheet = dynamic(() => import("./claude-return-sheet").then((m) => m.ClaudeReturnSheet), { ssr: false });

export function ClaudeReturn() {
  const pathname = usePathname();
  const recipes = useSearchParams().get("view") === "recipes";
  const [back, setBack] = useState(false);

  useEffect(() => {
    // Loading a page again hides this one too, just after pagehide. That isn't going to Claude.
    let unloading = false;
    const unload = () => void (unloading = true);
    const look = () => {
      if (document.visibilityState === "hidden") {
        if (!unloading) leaveOnTrip(tripStore(), Date.now());
      } else setBack(backFromTrip(tripStore(), Date.now()));
    };
    // Back from the browser's own copy of the page.
    const show = () => {
      unloading = false;
      look();
    };
    look();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pagehide", unload);
    window.addEventListener("pageshow", show);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pagehide", unload);
      window.removeEventListener("pageshow", show);
    };
    // Again on each page, since a copy or a paste may have happened since.
  }, [pathname]);

  if (!back || !((pathname === "/" && !recipes) || pathname === "/plan/import")) return null;
  return <Sheet onDone={() => setBack(false)} />;
}
