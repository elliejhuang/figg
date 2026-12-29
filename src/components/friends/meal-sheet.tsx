"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { clsx } from "clsx";
import { AlreadySaved } from "@/components/already-saved";
import { localIso, useToday } from "@/components/deck/use-today";
import { useFocusTrap } from "@/components/deck/use-focus-trap";
import { DetailTabs, type DetailTab } from "@/components/detail-tabs";
import { FigPhoto } from "@/components/fig";
import { Plate } from "@/components/plate";
import { PersonPicture } from "@/components/profile-picture";
import { linesOf } from "@/components/recipe-fields";
import { RecipeImage } from "@/components/recipe-image";
import { Stars } from "@/components/week-checkin/made-card";
import { createFlick } from "@/lib/flick";
import { comment, deleteComment, like, openMeal, saveCopy } from "@/lib/friends/actions";
import { COMMENT_MAX, type OpenedMeal, type Person, type PostComment, type SharedMeal, type SharedRecipe } from "@/lib/friends/types";
import { shortenAmount, splitAmount } from "@/lib/parse-ingredient";
import { PERIOD_COLOR, type SavedTwin } from "@/lib/plan/types";
import { plateFor } from "@/lib/plates";
import { CommentsButton, FAILED, LikeButton, useToast } from "./bits";
import { when } from "./when";

const EXIT_MS = 300;

/** Whether the focus is on nothing, or on something about to go, so moving it doesn't take it away from what she's doing. */
const focusIsFree = (going: string) => {
  const at = document.activeElement;
  return !at || at === document.body || !!at.closest(going);
};

/** What was used, amounts in their own column, as on your own recipes but not editable. */
function Ingredients({ rows, servings }: { rows: SharedRecipe["ingredients"]; servings: number }) {
  const used = rows.filter((r) => r.selected);
  if (!used.length) return <p className="py-3 text-[15px] leading-5 text-ink/75">No ingredients yet.</p>;
  return (
    <>
    <p className="flex min-h-11 items-center justify-between text-[15px] leading-5">This recipe makes <span className="font-medium tabular-nums">{servings === 1 ? "1 serving" : `${servings} servings`}</span></p>
    <ul>
      {used.map((r) => {
        const { amount, rest } = splitAmount(r.raw);
        return (
          <li key={r.id} className="flex min-h-11 items-start gap-2.5 border-b border-ink/10 py-3 text-[15px] leading-5 last:border-0">
            <span className="w-20 shrink-0 text-fig tabular-nums">{shortenAmount(amount)}</span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{amount ? rest : r.raw}</span>
          </li>
        );
      })}
    </ul>
    </>
  );
}

function Steps({ method }: { method: string | null }) {
  const steps = linesOf(method);
  if (!steps.length) return <p className="py-3 text-[15px] leading-5 text-ink/75">No steps yet.</p>;
  return (
    <ol>
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3 py-2.5 text-[15px] leading-[22px]">
          <span aria-hidden className="w-4 shrink-0 text-fig tabular-nums">{i + 1}</span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{s}</span>
        </li>
      ))}
    </ol>
  );
}

function Comments({ mealId, comments, today, onComments, onRemoved, onError }: { mealId: number; comments: PostComment[]; today: string; onComments(to: (now: PostComment[]) => PostComment[]): void; /** Its button is gone, so the focus needs somewhere to go. */ onRemoved(): void; onError(text: string): void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  /** Deleting can't be undone, so it takes a second tap. */
  const [asking, setAsking] = useState<number | null>(null);
  const asked = useRef(0);
  const box = useRef<HTMLInputElement>(null);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const done = await comment(mealId, text).catch(() => ({ error: FAILED, comments: undefined }));
    setBusy(false);
    // What was typed stays until it's saved.
    if (done.error || !done.comments) return onError(done.error ?? FAILED);
    const { comments: all } = done;
    // What was typed while it was on its way stays.
    setText((now) => (now.startsWith(text) ? now.slice(text.length).trimStart() : now));
    onComments(() => all);
    if (focusIsFree("[data-post]")) box.current?.focus({ preventScroll: true }); // Post goes with the text
  };
  const remove = async (id: number, tapped: number) => {
    if (asking !== id) {
      asked.current = tapped;
      return setAsking(id);
    }
    // A double tap isn't a second thought.
    if (tapped - asked.current < 400) return;
    setAsking(null);
    const { error } = await deleteComment(id).catch(() => ({ error: FAILED }));
    if (error) return onError(error);
    onComments((now) => now.filter((c) => c.id !== id));
    if (focusIsFree(`[data-comment="${id}"]`)) onRemoved();
  };
  return (
    <>
      {comments.length > 0 && (
        <ul className="mt-3 flex flex-col gap-4">
          {comments.map((c) => (
            <li key={c.id} data-comment={c.id} className="flex gap-2.5">
              <PersonPicture fig={c.person.fig} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-1.5">
                  <span className="truncate text-[15px] leading-5 font-semibold">{c.person.name}</span>
                  <span className="shrink-0 text-[13px] leading-5 text-ink/75">{when(localIso(new Date(c.at)), today)}</span>
                </p>
                <p className="text-[15px] leading-[22px] whitespace-pre-line [overflow-wrap:anywhere]">{c.body}</p>
                {c.canDelete && (
                  <button type="button" aria-label={asking === c.id ? "Tap again to delete" : `Delete comment: ${c.body.slice(0, 40)}`} onClick={(e) => remove(c.id, e.timeStamp)} onBlur={() => setAsking((a) => (a === c.id ? null : a))} className="-my-1.5 flex min-h-11 items-center rounded-sm text-[13px] leading-5 text-fig hover:text-ink focus-visible:outline-ink">
                    {asking === c.id ? "Tap again to delete" : "Delete"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="mt-4 flex items-center gap-2">
        <input
          ref={box}
          aria-label="Add a comment"
          placeholder="Add a comment"
          maxLength={COMMENT_MAX}
          autoComplete="off"
          enterKeyHint="send"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-btn border-0 bg-white/60 px-3.5 text-[15px] leading-5 placeholder:text-fig focus:bg-white focus-visible:outline-2 focus-visible:outline-ink"
        />
        {text.trim() && <button type="submit" data-post disabled={busy} className="h-11 shrink-0 rounded-btn bg-fig px-4 text-[15px] leading-5 font-medium text-white hover:opacity-90 focus-visible:outline-ink disabled:opacity-50">Post</button>}
      </form>
    </>
  );
}

/**
 * A meal someone made, opened. Ellie, Dec 28: "when you click on the recipe, I kind of want to see like the actual recipe and
 * then the comments", with "a little divider line" and a label between them. Laid out like your own recipes.
 */
export function MealSheet({ meal, person, at, onClose }: { meal: SharedMeal; person: Person; at?: "comments"; onClose(): void }) {
  const router = useRouter();
  const today = useToday(localIso(new Date()));
  const [data, setData] = useState<OpenedMeal | "missing" | null>(null);
  const [tab, setTab] = useState<DetailTab>("ingredients");
  const [shown, setShown] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [twin, setTwin] = useState<SavedTwin | null>(null);
  const [toast, say] = useToast();
  const uid = useId();
  const panel = useRef<HTMLDivElement>(null);
  const talk = useRef<HTMLElement>(null);
  const closing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef<{ y: number; flick: ReturnType<typeof createFlick> } | null>(null);
  const loaded = data && data !== "missing" ? data : null;
  const color = PERIOD_COLOR[meal.period];

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setShown(false);
    setDragY(null);
    timer.current = setTimeout(onClose, EXIT_MS);
  };

  useFocusTrap(panel);
  useEffect(() => {
    // On the window: focus can be on nothing, after what had it is gone. First (`true`), while the box over this one is still
    // open: it closes itself on the same Escape, and this would then close as well.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !twin && close();
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  useEffect(() => {
    let live = true;
    openMeal(meal.mealId).then((d) => live && setData(d ?? "missing"), () => live && setData("missing"));
    // Two frames: the off-screen position has to be painted once or there's nothing to slide from.
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        setShown(true);
        panel.current?.focus({ preventScroll: true });
      });
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer.current);
    };
  }, [meal.mealId]);
  useEffect(() => {
    if (loaded && at === "comments") talk.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only as it arrives, not after each comment
  }, [!loaded]);

  const change = (to: (d: OpenedMeal) => OpenedMeal) => setData((d) => (d && d !== "missing" ? to(d) : d));
  const setLiked = (on: boolean) => change((d) => (d.post.liked === on ? d : { ...d, post: { ...d.post, liked: on, likes: d.post.likes + (on ? 1 : -1) } }));
  const onLike = async (on: boolean) => {
    setLiked(on);
    const { error } = await like(meal.mealId, on).catch(() => ({ error: FAILED }));
    if (!error) return;
    setLiked(!on);
    say(error);
  };
  const save = async (anyway = false) => {
    if (saving) return;
    setSaving(true);
    const done = await saveCopy(meal.recipeId, anyway).catch(() => ({ error: FAILED, twin: undefined, id: undefined }));
    setSaving(false);
    if (done.twin) return setTwin(done.twin);
    if (done.error || !done.id) return say(done.error ?? FAILED);
    const id = done.id;
    change((d) => ({ ...d, post: { ...d.post, saved: true }, recipe: { ...d.recipe, copyId: id } }));
    say("Saved to your recipes");
  };

  const mine = loaded?.post.mine;
  const button = "flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-btn px-5 text-[15px] leading-5 font-medium focus-visible:outline-ink";

  return createPortal(
    <>
    <div className="fixed inset-0 z-50" onClick={(e) => !panel.current?.contains(e.target as Node) && close()}>
      <div aria-hidden className={clsx("absolute inset-0 bg-black/25 transition-opacity duration-300 motion-reduce:duration-150", !shown && "opacity-0")} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={meal.title}
        tabIndex={-1}
        className={clsx(
          "absolute inset-x-0 top-[10dvh] bottom-0 mx-auto flex max-w-md flex-col overflow-hidden rounded-t-[28px] text-ink outline-none",
          dragY === null && "transition-[transform,opacity] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:[transform:none]! motion-reduce:duration-150",
          shown ? "duration-[420ms]" : "duration-300",
          dragY === null && (shown ? "[transform:translateY(0)]" : "[transform:translateY(100%)] motion-reduce:opacity-0"),
        )}
        style={{ backgroundColor: color, ...(dragY !== null ? { transform: `translateY(${dragY}px)` } : null) }}
      >
        <div
          className="flex h-[52px] shrink-0 touch-none items-start justify-end px-2 pt-2"
          onPointerDown={(e) => {
            if (closing.current || (e.target as HTMLElement).closest("button")) return;
            start.current = { y: e.clientY, flick: createFlick() };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!start.current) return;
            start.current.flick.add(e.clientY, performance.now());
            setDragY(Math.max(0, e.clientY - start.current.y));
          }}
          onPointerUp={(e) => {
            const s = start.current;
            start.current = null;
            if (!s) return;
            const dy = e.clientY - s.y;
            if (dy > 110 || (s.flick.speed(performance.now()) > 0.6 && dy > 30)) close();
            else setDragY(null);
          }}
          onPointerCancel={() => {
            start.current = null;
            setDragY(null);
          }}
        >
          <div aria-hidden className="pointer-events-none absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-black/20" />
          <button type="button" onClick={close} aria-label="Close" className="flex size-11 items-center justify-center rounded-full hover:opacity-60 focus-visible:outline-ink"><X size={20} strokeWidth={1.75} /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          <header className="flex items-center gap-4">
            <span className="relative isolate size-[104px] shrink-0 overflow-hidden rounded-full">
              <Plate name={plateFor({ id: meal.recipeId, plate: meal.plate })}>
                {meal.photoUrl ? <RecipeImage src={meal.photoUrl} sizes="120px" eager draggable={false} crop={meal.crop ?? undefined} /> : <FigPhoto />}
              </Plate>
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="line-clamp-3 text-[20px] leading-[26px] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere]">{meal.title}</h2>
              <Link href={mine ? "/profile" : `/friends/${person.id}`} onClick={close} className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-sm text-[13px] leading-[18px] text-ink/75 hover:text-ink focus-visible:outline-ink">
                <PersonPicture fig={person.fig} className="size-6" />
                <span className="truncate">{mine ? "You" : person.name}</span>
                <span className="shrink-0">{when(meal.date, today)}</span>
              </Link>
              {meal.rating && <Stars rating={meal.rating} />}
            </div>
          </header>

          {loaded && (
            <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
              <div className="flex gap-3">
                <LikeButton onColor title={meal.title} likes={loaded.post.likes} liked={loaded.post.liked} onLike={onLike} />
                <CommentsButton title={meal.title} comments={loaded.comments.length} onClick={() => talk.current?.scrollIntoView({ block: "start", behavior: "smooth" })} />
              </div>
              {!mine && (loaded.recipe.copyId ? (
                <Link href={`/recipes/${loaded.recipe.copyId}`} className={clsx(button, "bg-white/60 hover:bg-white/80")}><Check aria-hidden size={18} strokeWidth={2} />Saved</Link>
              ) : (
                <button type="button" disabled={saving} onClick={() => save()} className={clsx(button, "bg-fig text-white hover:opacity-90 disabled:opacity-50")}>Save recipe</button>
              ))}
            </div>
          )}

          {loaded ? (
            <>
              <DetailTabs label="Recipe details" className="mt-3" tab={tab} onTab={setTab} panelId={`${uid}-panel`} idFor={(t) => `${uid}-${t}`} />
              <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${tab}`} className="pt-2">
                {tab === "ingredients" ? <Ingredients rows={loaded.recipe.ingredients} servings={loaded.recipe.servings} /> : <Steps method={loaded.recipe.steps} />}
              </div>
              <section ref={talk} tabIndex={-1} aria-labelledby={`${uid}-comments`} className="mt-4 border-t border-ink/20 pt-5 outline-none">
                <h3 id={`${uid}-comments`} className="text-[17px] leading-[22px] font-semibold tracking-[-0.01em]">Comments</h3>
                <Comments mealId={meal.mealId} comments={loaded.comments} today={today} onComments={(to) => change((d) => ({ ...d, comments: to(d.comments) }))} onRemoved={() => talk.current?.focus({ preventScroll: true })} onError={say} />
              </section>
            </>
          ) : data === "missing" ? (
            <p className="py-10 text-center text-[15px] text-ink/75">Couldn’t open that recipe.</p>
          ) : null}
        </div>
        {toast}
      </div>
    </div>
      {/* Beside the sheet, not in it, or a tap in here would count as one outside the sheet and close it. */}
      {twin && (
        <AlreadySaved
          twin={twin}
          onOpen={() => router.push(`/recipes/${twin.id}`)}
          onAdd={() => {
            setTwin(null);
            void save(true);
          }}
          onClose={() => setTwin(null)}
        />
      )}
    </>,
    document.body,
  );
}
