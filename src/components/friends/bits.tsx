"use client";

import { useEffect, useState, useTransition } from "react";
import { Heart, MessageCircle } from "lucide-react";
import { clsx } from "clsx";
import { onWhite } from "@/components/profile-picture";
import { follow } from "@/lib/friends/actions";
import type { Person } from "@/lib/friends/types";
import { TOAST_MS } from "@/lib/toast";

export const FAILED = "Couldn’t save that. Try again.";

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** A short message over the tab bar. */
export function useToast() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => setText(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [text]);
  const toast = (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(7rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-5">
      {text && <div className="fade-in flex min-h-[52px] items-center rounded-toast bg-ink px-5 py-3 text-[15px] leading-5 text-white">{text}</div>}
    </div>
  );
  return [toast, setText] as const;
}

const act = "flex h-11 items-center gap-1.5 rounded-sm text-[15px] leading-5 font-medium tabular-nums hover:opacity-70 focus-visible:outline-ink";

/** `onColor`: on a sheet in the meal's colour, where the red of the count has to be darker to read. */
export function LikeButton({ title, likes, liked, onColor, onLike }: { title: string; likes: number; liked: boolean; onColor?: boolean; onLike(on: boolean): void }) {
  return (
    <button type="button" aria-pressed={liked} aria-label={`Like ${title}, ${likes} ${likes === 1 ? "like" : "likes"}`} onClick={() => onLike(!liked)} className={clsx(act, "min-w-11", liked && (onColor ? "text-[#b02a41]" : "text-[#c22f49]"))}>
      <Heart aria-hidden size={20} strokeWidth={1.75} className={clsx(liked && "fill-[#d8495c] stroke-[#d8495c]")} />
      {likes > 0 && likes}
    </button>
  );
}

export function CommentsButton({ title, comments, onClick }: { title: string; comments: number; onClick(): void }) {
  return (
    <button type="button" aria-label={`Comments on ${title}, ${comments}`} onClick={onClick} className={clsx(act, "min-w-11")}>
      <MessageCircle aria-hidden size={20} strokeWidth={1.75} />
      {comments > 0 && comments}
    </button>
  );
}

/** Ellie, Dec 27: following is one tap, with no approval. */
export function FollowButton({ person, following, className, onError }: { person: Person; following: boolean; className?: string; onError(text: string): void }) {
  const [on, setOn] = useState(following);
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Following ${person.name}` : `Follow ${person.name}`}
      onClick={() => {
        if (busy) return;
        const next = !on;
        setOn(next);
        start(async () => {
          const { error } = await follow(person.id, next).catch(() => ({ error: FAILED }));
          if (!error) return;
          setOn(!next);
          onError(error);
        });
      }}
      className={clsx("flex", onWhite, !on && "bg-fig! text-white! hover:opacity-90", className)}
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}
