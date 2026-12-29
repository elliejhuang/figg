"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { clsx } from "clsx";
import { MadeGrid, mealCount } from "@/components/profile/meal-grid";
import { ProfileTop, nameText, onColor } from "@/components/profile-picture";
import type { Profile, SharedMeal } from "@/lib/friends/types";
import { FollowButton, firstName, useToast } from "./bits";
import { MealSheet } from "./meal-sheet";

/** Someone else's profile: the same page as your own, with Follow where Edit profile is (Ellie, Dec 28). */
export function FriendProfile({ person, following, meals }: Profile) {
  const [open, setOpen] = useState<SharedMeal | null>(null);
  const [toast, say] = useToast();
  return (
    <div className="mx-auto max-w-md">
      <ProfileTop
        look={person}
        back={<Link href="/friends" aria-label="Back to Friends" className={clsx("icon-btn", onColor)}><ChevronLeft size={20} strokeWidth={1.75} /></Link>}
        action={<FollowButton person={person} following={following} onError={say} />}
      >
        <h1 className={clsx(nameText, "[overflow-wrap:anywhere]")}>{person.name}</h1>
        {meals.length > 0 && <p className="mt-0.5 text-[15px] leading-5 text-fig tabular-nums">{mealCount(meals.length)}</p>}
      </ProfileTop>
      <MadeGrid meals={meals} onOpen={(m) => setOpen(m)} empty={`${firstName(person.name)} hasn’t made anything yet.`} />
      {open && <MealSheet key={open.mealId} meal={open} person={person} onClose={() => setOpen(null)} />}
      {toast}
    </div>
  );
}
