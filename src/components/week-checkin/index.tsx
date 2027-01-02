"use client";

/**
 * "Plan next week": the weekly check-in. Her profile, last week's made meals, how it went, leftovers, other factors, photos, notes;
 * one Copy for Claude, then paste Claude's reply to import the new week.
 * Everything she types is kept on this device and prefilled next visit.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronLeft, Droplet, Flower2, Leaf, Moon, Snowflake, Sprout, Sun, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";
import { copyMessage } from "@/lib/copy-message";
import { judgeDishListed, judgeMeal, rateMeal, saveToWheel } from "@/lib/plan/actions";
import { keepWeekNotes, lastWeekAction, pastWeekNotes } from "@/lib/plan/checkin-actions";
import { CLAUDE_URL, COPY_TITLE, awaitsReply, pastedOnTrip, startTrip, tripStore } from "@/lib/plan/claude-trip";
import {
  AUTO, CYCLE, SEASONS, buildCopyText, dishOf, localDay, noMore, pastWords, ratingsOf, seasonOf, weekWords,
  type DishLook, type HistoryMeal, type LastWeek, type MadeMeal, type WeekNote, type WeekWords, type WheelRecipe,
} from "@/lib/plan/checkin";
import { setDay, weekAhead } from "@/lib/plan/coming-up";
import { afterTap, sayOf } from "@/lib/plan/dish-say";
import { latestSaves } from "@/lib/plan/latest-save";
import { PERIOD_COLOR, type CookedMeal, type DishVerdict, type Say, type Verdict } from "@/lib/plan/types";
import { CookedSheet, uploadToRecipe, type CookedActions } from "@/components/deck/cooked-sheet";
import { LastMeals } from "./last-meals";
import { wheelPeriod } from "./history";
import { RecipeSheet } from "../recipe-sheet";
import { AboutMe } from "./about-me";
import { ComingUp } from "./coming-up";
import { NewShare } from "./new-share";
import { PastNotes } from "./past-notes";
import { useSavedCheckin } from "./use-saved-checkin";
import { FactorRow } from "./factor-row";
import { Attachments, type Attachment } from "./attachments";
import { REPLY_HINT, sheet, soft, replyBox } from "./styles";
import { WeekReview } from "./week-review";

type Look = { Icon: LucideIcon; color: string };
const SEASON_LOOK: Record<string, Look> = {
  Winter: { Icon: Snowflake, color: "bg-lilac" },
  Spring: { Icon: Flower2, color: "bg-sage" },
  Summer: { Icon: Sun, color: "bg-blush" },
  Autumn: { Icon: Leaf, color: "bg-blush" },
};
const CYCLE_LOOK: Record<string, Look> = {
  period: { Icon: Droplet, color: "bg-lilac" },
  follicular: { Icon: Sprout, color: "bg-lilac" },
  ovulation: { Icon: Sun, color: "bg-lilac" },
  luteal: { Icon: Moon, color: "bg-lilac" },
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-6">
      <h2 id={id} className="mb-2 text-[17px] leading-6 font-medium">{title}</h2>
      {children}
    </section>
  );
}

/** Feedback r6: the label is the box's own filler text, not a heading above it. */
/** Feedback r7: `tall` boxes are twice the height. The box grows with its text, so `rows` alone does nothing. */
/** Ellie, Dec 28: past notes "should be separated by input field and should be near the input fields", so each box has its own, inside it. */
function Box({ label, value, onChange, onPast }: { label: string; value: string; onChange(v: string): void; /** Missing while there is nothing to look back at. */ onPast?(): void }) {
  return (
    <div className="relative">
      {/* The room under the words is always there, so nothing moves when the button arrives. */}
      <textarea aria-label={label} placeholder={label} rows={1} value={value} onChange={(e) => onChange(e.target.value)} className={clsx(soft, "block min-h-28 pb-12!")} />
      {onPast && (
        <button type="button" aria-label={`Past notes: ${label}`} onClick={onPast} className="absolute bottom-0.5 left-2 min-h-11 rounded-btn px-3 text-[13px] leading-5 font-medium text-fig hover:text-ink focus-visible:-outline-offset-4 focus-visible:outline-ink">
          Past notes
        </button>
      )}
    </div>
  );
}

/** What the phone remembers about the last copy is read as the page opens; copying here is state of its own. */
const noChanges = () => () => {};

/** Today where she is, YYYY-MM-DD. */
const today = () => localDay(new Date());

const count = (n: number, what: string) => (n ? `${n} ${what}` : "");

export function WeekCheckin() {
  const { state, latest, patch } = useSavedCheckin();
  const [meals, setMeals] = useState<MadeMeal[] | null>(null);
  const [lastFailed, setLastFailed] = useState(false);
  const [judgeFailed, setJudgeFailed] = useState<{ at: "last" | "list"; when: number } | null>(null);
  const [rest, setRest] = useState<Omit<LastWeek, "made" | "ratings">>({ missed: [], targets: "" });
  const history = rest.history ?? [];
  const [editing, setEditing] = useState<CookedMeal | null>(null);
  const [editFrom, setEditFrom] = useState<"rate" | "wheel">("rate");
  const [recipe, setRecipe] = useState<MadeMeal | WheelRecipe | null>(null);
  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [past, setPast] = useState<WeekNote[]>([]);
  const [pastOpen, setPastOpen] = useState<keyof WeekWords | null>(null);
  const [copied, setCopied] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  /** Copied, now or within the day: shows the way to Claude, and the box for the reply. */
  const ready = useSyncExternalStore(noChanges, () => awaitsReply(tripStore(), Date.now()), () => false) || justCopied;
  const [copyFailed, setCopyFailed] = useState(false);
  /** After a copy with photos added: whether they went along. Null before that, and once the photos change. */
  const [photosWent, setPhotosWent] = useState<boolean | null>(null);
  const [reply, setReply] = useState("");
  const started = useRef(false);
  /** Counts the changes made here, so a slower reload can tell it is out of date. */
  const changes = useRef(0);
  const [saveSaid] = useState(() => latestSaves<DishVerdict | undefined>());
  const whys = useRef(new Map<string, Pick<Verdict, "reasons" | "note">>());

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    loadLast();
    // Words written before there was a history go into it first, or this week's would replace them. Without a connection
    // the history just isn't offered this time.
    const words = weekWords(latest.current);
    pastWeekNotes()
      .then(async (all) => {
        if (all.length) return all;
        await keepWeekNotes(words, null);
        return pastWeekNotes();
      })
      .then(setPast, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the page opens
  }, []);

  const write = (key: "how" | "leftovers", value: string) => patch({ text: { ...latest.current.text, [key]: value } });
  const kept = (meals ?? []).filter((m) => !state.leftOut.includes(m.id));

  function loadLast() {
    setLastFailed(false);
    // A request that hangs must not keep Copy waiting forever.
    const slow = setTimeout(() => setLastFailed(true), 10_000);
    lastWeekAction().finally(() => clearTimeout(slow)).then(
      ({ made, ...others }) => {
        setLastFailed(false);
        setMeals(made);
        setRest(others);
      },
      () => setLastFailed(true),
    );
  }

  async function copy(withPhotos = true) {
    const text = buildCopyText(latest.current, meals && kept, new Date(), photos.length, { ...rest, ratings: ratingsOf(history) });
    try {
      const went = await copyMessage(text, withPhotos ? photos.map((p) => p.url) : []);
      setPhotosWent(photos.length > 0 ? went : null);
    } catch {
      // Safari allows one try per tap, so if the photos were the trouble, words only is the way through.
      setPhotosWent(photos.length > 0 ? true : null);
      setCopyFailed(true);
      return;
    }
    setCopyFailed(false);
    // Kept behind the scenes: the copy itself has worked either way.
    keepWeekNotes(weekWords(latest.current), today()).then(pastWeekNotes).then(setPast, () => {});
    setCopied(true);
    // Ellie, Dec 28: the paste box has no toggle, "it should just appear after u hit copy".
    setJustCopied(true);
    startTrip(tripStore(), Date.now());
    setTimeout(() => setCopied(false), 1800);
  }

  const edit = (m: MadeMeal, from: "rate" | "wheel" = "rate") => {
    if (m.recipeId === undefined) return;
    setEditFrom(from);
    setEditing({ mealId: m.id, recipeId: m.recipeId, title: m.title, rating: m.rating, note: m.note, inRotation: !!m.inRotation, period: m.period, photoUrl: m.photoUrl, imageUrl: m.imageUrl, plate: m.plate, crop: m.crop });
  };
  /** Brings the lists up to date after a sheet closes. If this fails they just stay as they were. */
  const reloadQuietly = () => {
    const before = changes.current;
    lastWeekAction().then(({ made, ...others }) => {
      // A rating given meanwhile is newer than this.
      if (before !== changes.current) return;
      setMeals(made);
      setRest(others);
    }, () => {});
  };
  /** A saved change shows everywhere the meal does, without loading the page again. */
  const changed = (is: (m: MadeMeal) => boolean, change: Partial<MadeMeal>) => {
    changes.current++;
    setMeals((all) => all && all.map((m) => (is(m) ? { ...m, ...change } : m)));
    setRest((all) => ({ ...all, history: all.history?.map((m): HistoryMeal => (is(m) ? { ...m, ...change } as HistoryMeal : m)) }));
  };
  const editActions: CookedActions = {
    async rate(id, rating, note) {
      await rateMeal(id, rating, note);
      changed((m) => m.id === id, { rating, note: note.trim() || null });
    },
    async saveToWheel(id) {
      await saveToWheel(id);
      const recipe = editing?.recipeId;
      changed((m) => m.recipeId === recipe, { inRotation: true });
    },
    async uploadPhoto(recipeId, file, replace, mealId) {
      const photoUrl = await uploadToRecipe(recipeId, file, replace, mealId);
      changed((m) => m.recipeId === recipeId, { photoUrl, crop: undefined });
      return photoUrl;
    },
  };

  const lookBack = (key: keyof WeekWords) => (pastWords(past, key, today()).length ? () => setPastOpen(key) : undefined);
  const season = seasonOf(new Date());
  const waiting = meals === null && !lastFailed;
  const skipped = rest.missed.filter((m) => !m.swappedFor).length;
  const missed = [count(skipped, "skipped"), count(rest.missed.length - skipped, "swapped")].filter(Boolean).join(", ");
  const off = noMore(ratingsOf(history), rest.verdicts, state.leftOut);
  /** A tap on a dish, in Last week or in the Menu blacklist: one set of answers and one line of saves for both. */
  const judge = (key: string, title: string, tap: Say, at: "last" | "list", send: (next: Verdict | null) => Promise<unknown>) => {
    const was = rest.verdicts?.find((v) => v.key === key);
    const low = noMore(ratingsOf(history), [], state.leftOut).some((d) => d.key === key);
    // Why she deleted it comes back if she deletes it again.
    if (was?.reasons.length || was?.note) whys.current.set(key, was);
    const why = whys.current.get(key);
    const next = afterTap(tap, sayOf(key, off, rest.verdicts), { low, today: today(), kept: { reasons: why?.reasons ?? [], note: why?.note ?? "", then: was?.then } });
    const put = (v: DishVerdict | undefined) => setRest((all) => ({ ...all, verdicts: [...(all.verdicts ?? []).filter((x) => x.key !== key), ...(v ? [v] : [])] }));
    changes.current++;
    setJudgeFailed(null);
    const now = next ? { ...next, key, title } : undefined;
    put(now);
    void saveSaid(key, was, now, () => send(next), put).then((ok) => ok || setJudgeFailed({ at, when: performance.now() }));
  };
  const saysOf = (key: string) => ({ say: sayOf(key, off, rest.verdicts), until: off.find((d) => d.key === key)?.until });
  // Her history has the meal each dish was for; the rest only have their recipe.
  const looks: Record<string, DishLook> = { ...rest.looks };
  for (const m of [...rest.missed, ...[...history].sort((a, b) => a.date.localeCompare(b.date))]) {
    const had = looks[dishOf(m)];
    if (m.recipeId === undefined) continue;
    const pictured = m.photoUrl || m.imageUrl || !had;
    looks[dishOf(m)] = pictured ? { recipeId: m.recipeId, period: m.period, photoUrl: m.photoUrl ?? null, imageUrl: m.imageUrl, plate: m.plate, crop: m.crop } : { ...had, period: m.period };
  }
  const lastMeals = (
    <>
      <LastMeals
        made={kept}
        // Ellie, Dec 30: "maybe last week it should show like the ones that you skipped".
        missed={rest.missed}
        says={saysOf}
        onSay={(m, tap) => judge(dishOf(m), m.dish ?? m.title, tap, "last", (next) => judgeMeal(m.id, next))}
        onOpen={(m) => {
          if (m.recipeId === undefined) return;
          setRecipe("rating" in m ? m : { recipeId: m.recipeId, title: m.title, periods: [m.period], lastMade: null, photoUrl: m.photoUrl ?? null, imageUrl: m.imageUrl, plate: m.plate, crop: m.crop });
        }}
      />
      <p role="status" className="px-1 text-[13px] leading-5 text-secondary">{judgeFailed?.at === "last" && <span className="mt-2 block">Couldn’t save that. Try again.</span>}</p>
    </>
  );
  // Which week comes next depends on the plan she has, so the dates wait for it.
  const week = waiting ? null : weekAhead(today(), rest.weekOf);
  const shownSeason = state.season === AUTO ? season : state.season;

  return (
    <div data-ground="lilac" className="mx-auto max-w-xl">
      <Link href="/" aria-label="Back to meal plan" className="icon-btn">
        <ChevronLeft size={20} strokeWidth={1.75} />
      </Link>
      <h1 className="mt-4 text-[28px] leading-9 font-medium tracking-[-0.02em]">Plan next week</h1>

      <AboutMe state={state} patch={patch} made={{ history, wheel: rest.wheel ?? [], onEdit: edit, onOpen: setRecipe }} noMore={lastFailed ? undefined : { dishes: meals && off, looks, says: (d) => saysOf(d.key), onSay: (d, tap) => judge(d.key, d.title, tap, "list", (next) => judgeDishListed(d.title, next)), failed: judgeFailed?.at === "list" ? judgeFailed.when : 0, onOpen: (d, look) => setRecipe({ ...look, title: d.title, periods: [look.period], lastMade: null }) }} />

      <Section id="sec-last" title="Last week">
        {lastFailed ? (
          <p className={clsx(sheet, "flex items-center justify-between text-[15px] leading-6 text-secondary")}>
            Couldn&apos;t load last week.
            <button type="button" onClick={loadLast} className="min-h-11 rounded-btn px-3 font-medium text-ink">Try again</button>
          </p>
        ) : meals === null ? (
          <p aria-hidden className={clsx(sheet, "invisible text-[15px] leading-6")}>&nbsp;</p>
        ) : kept.length ? (
          <>
            {/* Feedback r10: one short line, above the meals. */}
            <p className="-mt-1 mb-3 truncate text-[13px] leading-5 text-fig">Swipe left to love, mute or delete{missed && ` · ${missed}`}</p>
            {lastMeals}
          </>
        ) : (
          <>
            <p className={clsx(sheet, "text-[15px] leading-6 text-secondary")}>{meals.length ? "Everything is left out." : "No meals marked made yet."}{missed && ` ${missed}.`}</p>
            {rest.missed.length > 0 && <div className="mt-2">{lastMeals}</div>}
          </>
        )}
        {/* Until Jan 1 a swipe left a meal out of the copy. Those stay out, so there has to be a way back. */}
        {meals && kept.length < meals.length && (
          <button type="button" onClick={() => patch({ leftOut: latest.current.leftOut.filter((id) => !meals.some((m) => m.id === id)) })} className="-ml-3 min-h-11 rounded-btn px-3 text-[15px] leading-5 font-medium text-ink">
            Put back <span className="font-normal text-fig">{meals.length - kept.length}</span>
          </button>
        )}
      </Section>

      <div className="mt-6 space-y-3">
        <Box label="How last week went" value={state.text.how ?? ""} onChange={(v) => write("how", v)} onPast={lookBack("how")} />
        <Box label="Leftover ingredients" value={state.text.leftovers ?? ""} onChange={(v) => write("leftovers", v)} onPast={lookBack("leftovers")} />
      </div>

      <Section id="sec-new" title="How many new recipes?">
        <NewShare value={state.newShare} onChange={(newShare) => patch({ newShare })} />
      </Section>

      <Section id="sec-coming" title="What’s happening next week?">
        <ComingUp
          week={week}
          days={state.days}
          onDay={(iso, plan) => week && patch({ days: setDay(latest.current.days, week, iso, plan) })}
          calendar={state.calendar}
          onCalendar={() => patch({ calendar: !latest.current.calendar })}
        />
      </Section>

      <Section id="sec-factors" title="Other factors">
        <div className="rounded-2xl bg-white px-5 py-2">
          <FactorRow
            label="Season"
            include="Include season"
            on={state.seasonOn}
            onToggle={() => patch({ seasonOn: !state.seasonOn })}
            value={shownSeason}
            options={SEASONS.map((s) => ({ value: s, label: s, ...SEASON_LOOK[s] }))}
            // Picking today's season goes back to following the date, so it never goes stale.
            onChange={(v) => patch({ season: v === season ? AUTO : v })}
          />
          <FactorRow
            label="Cycle phase"
            include="Include cycle phase"
            on={state.cycleOn}
            onToggle={() => patch({ cycleOn: !state.cycleOn })}
            value={state.cycle}
            options={CYCLE.map((c) => ({ value: c.toLowerCase(), label: c, ...CYCLE_LOOK[c.toLowerCase()] }))}
            onChange={(cycle) => patch({ cycle })}
          />
        </div>
      </Section>

      <Section id="sec-media" title="Additional media">
        <div className={sheet}>
          <Attachments
            photos={photos}
            onChange={(next) => {
              setPhotosWent(null);
              setPhotos(next);
            }}
          />
        </div>
      </Section>

      <div className="mt-6">
        <Box label="Additional notes" value={state.notes} onChange={(notes) => patch({ notes })} onPast={lookBack("notes")} />
      </div>

      <button
        type="button"
        aria-label="Copy for Claude"
        // Copying before last week is in would leave it out without a word.
        disabled={waiting}
        onClick={() => copy()}
        className="mt-6 h-14 w-full rounded-btn bg-blush text-[17px] font-semibold text-ink hover:bg-blush-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60 disabled:hover:bg-blush"
      >
        <span aria-hidden>{copied ? "Copied" : "Copy for Claude"}</span>
      </button>
      <p className="mt-2 text-center text-[13px] leading-5 text-fig" aria-live="polite">
        {waiting
          ? "Loading last week"
          : copyFailed
            ? "Couldn't copy. Tap to try again."
            : photosWent === true
              ? `Copied with ${count(photos.length, photos.length === 1 ? "photo" : "photos")}. Paste it into Claude.`
              : photosWent === false
                ? "Copied the words. Add the photos in Claude yourself."
                : copied
                  ? "Copied. Paste it into Claude."
                  : "Includes the format Claude should reply in."}
      </p>
      {ready && (
        <a href={CLAUDE_URL} target="_blank" rel="noopener noreferrer" className="mt-3 flex h-12 w-full items-center justify-center rounded-btn bg-fig text-[15px] font-medium text-white hover:opacity-90">
          Open Claude
        </a>
      )}
      {photosWent && (
        <button type="button" onClick={() => copy(false)} className="mx-auto flex h-11 items-center rounded-btn-sm px-4 text-[15px] text-fig hover:text-ink focus-visible:outline-2 focus-visible:outline-ink">
          Copy only the words
        </button>
      )}

      {ready && (
        <div className="mt-3">
          <textarea
            aria-label="Claude's reply"
            value={reply}
            onChange={(e) => {
              setReply(e.target.value);
              // It's here, so there's nothing left to ask for when she comes back.
              if (e.target.value.trim() && !e.target.value.trimStart().startsWith(COPY_TITLE)) pastedOnTrip(tripStore(), Date.now());
            }}
            rows={8}
            placeholder={REPLY_HINT}
            className={replyBox}
          />
          <WeekReview onPage reply={reply} saved={rest.saved ?? []} />
        </div>
      )}
      {pastOpen && <PastNotes of={pastOpen} all={pastWords(past, pastOpen, today())} onClose={() => setPastOpen(null)} />}
      {recipe?.recipeId !== undefined && (
        <RecipeSheet
          key={recipe.recipeId}
          recipe={{ id: recipe.recipeId, title: recipe.title, imageUrl: recipe.imageUrl ?? null, coverPhotoUrl: recipe.photoUrl, plate: recipe.plate }}
          color={PERIOD_COLOR["id" in recipe ? recipe.period : wheelPeriod(recipe)]}
          made={"id" in recipe ? { date: recipe.date, rating: recipe.rating, onRate: () => edit(recipe), onWheel: recipe.inRotation ? undefined : () => edit(recipe, "wheel") } : undefined}
          onClose={() => {
            setRecipe(null);
            // Its name, photo or place on the wheel may have changed in there.
            reloadQuietly();
          }}
        />
      )}
      {editing && <CookedSheet key={editing.mealId} meal={editing} start={editFrom} actions={editActions} onClose={() => {
            setEditing(null);
            // Its plate or photo may have changed.
            reloadQuietly();
          }} />}
    </div>
  );
}
