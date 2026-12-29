"use client";

import { startTransition, useOptimistic, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useToday } from "@/components/deck/use-today";
import { FigPhoto } from "@/components/fig";
import { FoodIcon } from "@/components/food-icons";
import { Plate } from "@/components/plate";
import { PersonPicture } from "@/components/profile-picture";
import { RecipeImage } from "@/components/recipe-image";
import { Stars } from "@/components/week-checkin/made-card";
import { like } from "@/lib/friends/actions";
import type { Post } from "@/lib/friends/types";
import { plateFor } from "@/lib/plates";
import { CommentsButton, FAILED, LikeButton, useToast } from "./bits";
import { MealSheet } from "./meal-sheet";
import { when } from "./when";

/** Ellie picked it in Paper, Dec 28: words on the left, "real photos" on the right, no cards, and meals small enough that four fit. */
function Row({ post, today, onOpen, onLike }: { post: Post; today: string; onOpen(at?: "comments"): void; onLike(on: boolean): void }) {
  const { person, title } = post;
  return (
    <li data-post={post.mealId} className="flex items-center justify-between gap-3 border-b border-rule pt-3 pb-1 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <Link href={post.mine ? "/profile" : `/friends/${person.id}`} className="flex min-h-11 min-w-0 items-center gap-2 rounded-sm text-[15px] leading-5 font-medium hover:opacity-60 focus-visible:outline-ink">
            <PersonPicture fig={person.fig} className="size-8" />
            <span className="truncate">{post.mine ? "You" : person.name}</span>
          </Link>
          <span className="shrink-0 text-[13px] leading-5 text-secondary">{when(post.date, today)}</span>
        </div>
        <button type="button" onClick={() => onOpen()} className="mt-0.5 flex min-h-11 w-full flex-col justify-center rounded-sm text-left hover:opacity-60 focus-visible:outline-ink">
          <span className="line-clamp-2 text-[17px] leading-[22px] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{title}</span>
          {post.rating && <span className="mt-1.5 flex"><Stars rating={post.rating} small /></span>}
        </button>
        <div className="flex gap-3">
          <LikeButton title={title} likes={post.likes} liked={post.liked} onLike={onLike} />
          <CommentsButton title={title} comments={post.comments} onClick={() => onOpen("comments")} />
        </div>
      </div>
      {/* The name beside it opens the same thing, so this one is only for a finger. */}
      <button type="button" aria-hidden tabIndex={-1} onClick={() => onOpen()} className="relative isolate size-[124px] shrink-0 overflow-hidden rounded-full max-[360px]:size-[104px]">
        <Plate name={plateFor({ id: post.recipeId, plate: post.plate })}>
          {post.photoUrl ? <RecipeImage src={post.photoUrl} sizes="124px" draggable={false} crop={post.crop ?? undefined} /> : <FigPhoto />}
        </Plate>
      </button>
    </li>
  );
}

export function Feed({ serverToday, following, posts, more, next }: { serverToday: string; following: boolean; posts: Post[]; more: boolean; next: number }) {
  const today = useToday(serverToday);
  const [toast, say] = useToast();
  const [open, setOpen] = useState<{ post: Post; at?: "comments" } | null>(null);
  const [shown, show] = useOptimistic(posts, (now, { id, on }: { id: number; on: boolean }) =>
    now.map((p) => (p.mealId === id && p.liked !== on ? { ...p, liked: on, likes: p.likes + (on ? 1 : -1) } : p)),
  );
  const onLike = (id: number, on: boolean) =>
    startTransition(async () => {
      show({ id, on });
      const { error } = await like(id, on).catch(() => ({ error: FAILED }));
      if (error) say(error);
    });

  return (
    <div className="mx-auto max-w-md">
      <header className="flex items-center justify-between">
        <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em]">Friends</h1>
        <Link href="/friends/find" aria-label="Find people" className="icon-btn"><Search size={20} strokeWidth={1.75} /></Link>
      </header>
      {following ? (
        shown.length ? (
          <ul className="mt-1">
            {shown.map((p) => <Row key={p.mealId} post={p} today={today} onOpen={(at) => setOpen({ post: p, at })} onLike={(on) => onLike(p.mealId, on)} />)}
          </ul>
        ) : (
          <p className="px-6 py-16 text-center text-[15px] leading-6 text-secondary">Nothing yet. Meals you and your friends make show up here.</p>
        )
      ) : (
        <div className="flex flex-col items-center px-6 pt-24 text-center">
          <FoodIcon name="friends" size={96} />
          <h2 className="mt-5 text-[20px] leading-7 font-medium">See what friends are cooking</h2>
          <p className="mt-1 max-w-[270px] text-[15px] leading-[22px] text-secondary">Follow someone and the meals they make show up here.</p>
          <Link href="/friends/find" className="btn btn-primary mt-5">Find people</Link>
        </div>
      )}
      {more && <Link href={`/friends?show=${next}`} scroll={false} className="mt-4 flex h-11 items-center justify-center rounded-btn bg-card text-[15px] leading-5 font-medium hover:bg-pill focus-visible:outline-ink">Show more</Link>}
      {open && <MealSheet key={open.post.mealId} meal={open.post} person={open.post.person} at={open.at} onClose={() => setOpen(null)} />}
      {toast}
    </div>
  );
}
