"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Search } from "lucide-react";
import { mealCount } from "@/components/profile/meal-grid";
import { PersonPicture } from "@/components/profile-picture";
import type { FoundPerson } from "@/lib/friends/types";
import { FollowButton, useToast } from "./bits";

export function FindPeople({ people, query }: { people: FoundPerson[]; query: string }) {
  const router = useRouter();
  const [text, setText] = useState(query);
  const [toast, say] = useToast();
  const asked = useRef(query);
  useEffect(() => {
    const q = text.trim();
    if (q === asked.current) return;
    const t = setTimeout(() => {
      asked.current = q;
      router.replace(q ? `/friends/find?q=${encodeURIComponent(q)}` : "/friends/find", { scroll: false });
    }, 250);
    return () => clearTimeout(t);
  }, [text, router]);

  return (
    <div className="mx-auto max-w-md">
      <header className="flex items-center gap-3">
        <Link href="/friends" aria-label="Back to Friends" className="icon-btn"><ChevronLeft size={20} strokeWidth={1.75} /></Link>
        <h1 className="text-[20px] leading-7 font-medium">Find people</h1>
      </header>
      <label className="mt-4 flex h-11 items-center gap-2 rounded-btn bg-card px-3.5 focus-within:outline-2 focus-within:outline-ink">
        <Search aria-hidden size={18} strokeWidth={1.75} className="shrink-0 text-secondary" />
        <input type="search" aria-label="Name" placeholder="Search by name" maxLength={40} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] leading-5 placeholder:text-secondary focus:outline-none" />
      </label>
      {people.length ? (
        <ul className="mt-2">
          {people.map((p) => (
            <li key={p.id} data-person={p.id} className="flex items-center gap-3 border-b border-rule py-2.5 last:border-0">
              <Link href={`/friends/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-sm hover:opacity-60 focus-visible:outline-ink">
                <PersonPicture fig={p.fig} className="size-12" />
                <span className="min-w-0">
                  <span className="block truncate text-[17px] leading-6 font-semibold tracking-[-0.01em]">{p.name}</span>
                  <span className="block text-[13px] leading-[18px] text-secondary tabular-nums">{mealCount(p.meals)}</span>
                </span>
              </Link>
              <FollowButton person={p} following={p.following} className="w-[104px] flex-none!" onError={say} />
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="px-6 py-16 text-center text-[15px] leading-6 text-secondary [overflow-wrap:anywhere]">{query ? `Nobody called “${query}” on Figg.` : "Nobody else is on Figg yet."}</p>
      )}
      {toast}
    </div>
  );
}
