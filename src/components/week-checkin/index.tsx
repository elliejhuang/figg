"use client";

/**
 * "Plan next week": the weekly check-in. Her profile, last week's made meals, how it went, leftovers, other factors, photos, notes;
 * one Copy for Claude, then paste Claude's reply to import the new week.
 * Everything she types is kept on this device and prefilled next visit.
 */
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, Droplet, Flower2, Leaf, Moon, Snowflake, Sprout, Sun, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";
import { dayTotals, parseWeek, withSavedNumbers } from "@/lib/plan/format";
import { copyMessage } from "@/lib/copy-message";
import { importWeekAction, rateMeal, saveToWheel } from "@/lib/plan/actions";
import { keepWeekNotes, lastWeekAction, pastWeekNotes } from "@/lib/plan/checkin-actions";
import {
  AUTO, CYCLE, SEASONS, buildCopyText, pastWords, ratingsOf, seasonOf, weekWords,
  type HistoryMeal, type LastWeek, type MadeMeal, type WeekNote, type WeekWords, type WheelRecipe,
} from "@/lib/plan/checkin";
import { PERIOD_COLOR, PERIOD_LABEL, type CookedMeal } from "@/lib/plan/types";
import { CookedSheet, uploadToRecipe, type CookedActions } from "@/components/deck/cooked-sheet";
import { MadeCard } from "./made-card";
import { wheelPeriod } from "./history";
import { RecipeSheet } from "../recipe-sheet";
import { AboutMe } from "./about-me";
import { PastNotes } from "./past-notes";
import { useSavedCheckin } from "./use-saved-checkin";
import { FactorRow } from "./factor-row";
import { Attachments, type Attachment } from "./attachments";
import { soft } from "./styles";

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

function weekday(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function within(value: number, target: number | undefined, tolerance: number) {
  return target === undefined || Math.abs(value - target) <= target * tolerance;
}

/** A heading on the purple, level with the words on the white card under it, as on the iPhone's own grouped lists. */
const sheet = "rounded-[24px] bg-white p-5";
function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-6">
      <h2 id={id} className="mx-5 mb-2 text-[17px] leading-6 font-medium">{title}</h2>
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

/** Today where she is, YYYY-MM-DD. */
const today = () => new Date().toLocaleDateString("en-CA");

const count = (n: number, what: string) => (n ? `${n} ${what}` : "");

export function WeekCheckin() {
  const router = useRouter();
  const { state, latest, patch } = useSavedCheckin();
  const [meals, setMeals] = useState<MadeMeal[] | null>(null);
  const [lastFailed, setLastFailed] = useState(false);
  const [rest, setRest] = useState<Omit<LastWeek, "made" | "ratings">>({ missed: [], targets: "" });
  const history = rest.history ?? [];
  const [editing, setEditing] = useState<CookedMeal | null>(null);
  const [recipe, setRecipe] = useState<MadeMeal | WheelRecipe | null>(null);
  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [past, setPast] = useState<WeekNote[]>([]);
  const [pastOpen, setPastOpen] = useState<keyof WeekWords | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  /** After a copy with photos added: whether they went along. Null before that, and once the photos change. */
  const [photosWent, setPhotosWent] = useState<boolean | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [saving, startSaving] = useTransition();
  const started = useRef(false);
  /** Counts the changes made here, so a slower reload can tell it is out of date. */
  const changes = useRef(0);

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
  const parsed = useMemo(() => (reply.trim() ? parseWeek(reply) : null), [reply]);
  const days = parsed?.ok ? dayTotals(withSavedNumbers(parsed.week, rest.saved ?? [])) : [];
  const targets = parsed?.ok ? parsed.week.targets : {};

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
    setTimeout(() => setCopied(false), 1800);
  }

  const edit = (m: MadeMeal) => {
    if (m.recipeId === undefined) return;
    setEditing({ mealId: m.id, recipeId: m.recipeId, title: m.title, rating: m.rating, note: m.note, inRotation: !!m.inRotation, period: m.period, photoUrl: m.photoUrl, imageUrl: m.imageUrl });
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

  function save() {
    setServerErrors([]);
    startSaving(async () => {
      const r = await importWeekAction(reply);
      if (r.ok) router.push("/");
      else setServerErrors(r.errors);
    });
  }

  const lookBack = (key: keyof WeekWords) => (pastWords(past, key, today()).length ? () => setPastOpen(key) : undefined);
  const season = seasonOf(new Date());
  const waiting = meals === null && !lastFailed;
  const skipped = rest.missed.filter((m) => !m.swappedFor).length;
  const missed = [count(skipped, "skipped"), count(rest.missed.length - skipped, "swapped")].filter(Boolean).join(", ");
  const shownSeason = state.season === AUTO ? season : state.season;

  return (
    <div data-ground="lilac" className="mx-auto max-w-xl">
      <Link href="/" aria-label="Back to meal plan" className="icon-btn">
        <ChevronLeft size={20} strokeWidth={1.75} />
      </Link>
      <h1 className="mt-4 text-[28px] leading-9 font-medium tracking-[-0.02em]">Plan next week</h1>

      <AboutMe state={state} patch={patch} made={{ history, wheel: rest.wheel ?? [], onEdit: edit, onOpen: setRecipe }} />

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
            <p className="mx-5 -mt-1 mb-3 truncate text-[13px] leading-5 text-fig">Swipe left to leave out{missed && ` · ${missed}`}</p>
            <div className="space-y-2 rounded-[24px] bg-white p-3">
              {kept.map((m) => (
                <MadeCard key={m.id} meal={m} onOpen={() => m.recipeId !== undefined && setRecipe(m)} onRemove={() => patch({ leftOut: [...latest.current.leftOut, m.id] })} />
              ))}
            </div>
          </>
        ) : (
          <p className={clsx(sheet, "text-[15px] leading-6 text-secondary")}>{meals.length ? "Everything is left out." : "No meals marked made yet."}{missed && ` ${missed}.`}</p>
        )}
        {/* Left-out meals stay left out, so there has to be a way back. */}
        {meals && kept.length < meals.length && (
          <button type="button" onClick={() => patch({ leftOut: latest.current.leftOut.filter((id) => !meals.some((m) => m.id === id)) })} className="ml-2 min-h-11 rounded-btn px-3 text-[15px] leading-5 font-medium text-ink">
            Put back <span className="font-normal text-fig">{meals.length - kept.length}</span>
          </button>
        )}
      </Section>

      <div className="mt-6 space-y-3">
        <Box label="How last week went" value={state.text.how ?? ""} onChange={(v) => write("how", v)} onPast={lookBack("how")} />
        <Box label="Leftover ingredients" value={state.text.leftovers ?? ""} onChange={(v) => write("leftovers", v)} onPast={lookBack("leftovers")} />
      </div>

      <Section id="sec-factors" title="Other factors">
        <div className="rounded-[24px] bg-white px-5 py-2">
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
      {photosWent && (
        <button type="button" onClick={() => copy(false)} className="mx-auto flex h-11 items-center rounded-btn-sm px-4 text-[15px] text-fig hover:text-ink focus-visible:outline-2 focus-visible:outline-ink">
          Copy only the words
        </button>
      )}

      <button
        type="button"
        aria-expanded={pasteOpen}
        onClick={() => setPasteOpen((o) => !o)}
        className="mt-2 flex h-12 w-full items-center justify-between rounded-xl px-5 text-[15px] text-fig hover:text-ink"
      >
        {"Paste Claude's reply"}
        {pasteOpen ? <ChevronDown aria-hidden size={20} strokeWidth={1.75} /> : <ChevronRight aria-hidden size={20} strokeWidth={1.75} />}
      </button>

      {pasteOpen && (
        <div className="mt-2">
          <textarea
            aria-label="Claude's reply"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={8}
            placeholder="Paste Claude's whole reply here"
            className={clsx(soft, "min-h-[186px] resize-y font-mono !text-[13px] leading-5")}
          />

          {parsed && !parsed.ok && (
            <ul className={clsx(sheet, "mt-3 space-y-1 text-[15px] leading-6 text-warn")}>
              {parsed.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}

          {parsed?.ok && (
            <div className={clsx(sheet, "mt-3")}>
              <h2 className="text-[15px] leading-6 font-medium">
                Week of {weekday(parsed.week.week_of)} · {parsed.week.meals.length} meals
              </h2>
              {parsed.week.notes && <p className="mt-1 text-[15px] leading-6 text-secondary">{parsed.week.notes}</p>}
              <ul className="mt-3 divide-y divide-rule">
                {days.map((d) => {
                  const dayMeals = parsed.week.meals.filter((m) => m.date === d.date);
                  const onTarget = within(d.calories, targets.calories, 0.1) && (targets.protein_g === undefined || d.protein >= targets.protein_g * 0.95);
                  return (
                    <li key={d.date} className="py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[15px] leading-6 font-medium">{weekday(d.date)}</span>
                        <span className={clsx("text-[13px] leading-5 tabular-nums", onTarget ? "text-secondary" : "text-warn")}>
                          {Math.round(d.calories)} kcal · {Math.round(d.protein)} g protein · {Math.round(d.fat)} g fat · {Math.round(d.fiber)} g fiber
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] leading-5 text-secondary">{dayMeals.map((m) => `${PERIOD_LABEL[m.period]}: ${m.title}`).join(" · ")}</p>
                    </li>
                  );
                })}
              </ul>
              {parsed.week.groceries.length > 0 && (
                <p className="mt-3 text-[13px] leading-5 text-secondary">
                  {parsed.week.groceries.length} grocery {parsed.week.groceries.length === 1 ? "item goes" : "items go"} into a new list.
                </p>
              )}
              {[...parsed.warnings, ...serverErrors].length > 0 && (
                <ul className="mt-3 space-y-1 text-[13px] leading-5 text-warn">
                  {[...parsed.warnings, ...serverErrors].map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
              <button type="button" onClick={save} disabled={saving} className="mt-5 h-14 w-full rounded-btn bg-fig text-[17px] font-semibold text-white hover:opacity-90 disabled:opacity-60">
                {saving ? "Adding…" : "Add to plan"}
              </button>
            </div>
          )}
        </div>
      )}
      {pastOpen && <PastNotes of={pastOpen} all={pastWords(past, pastOpen, today())} onClose={() => setPastOpen(null)} />}
      {recipe?.recipeId !== undefined && (
        <RecipeSheet
          key={recipe.recipeId}
          recipe={{ id: recipe.recipeId, title: recipe.title, imageUrl: recipe.imageUrl ?? null, coverPhotoUrl: recipe.photoUrl, plate: recipe.plate }}
          color={PERIOD_COLOR["id" in recipe ? recipe.period : wheelPeriod(recipe)]}
          made={"id" in recipe ? { date: recipe.date, rating: recipe.rating, onRate: () => edit(recipe) } : undefined}
          onClose={() => {
            setRecipe(null);
            // Its name, photo or place on the wheel may have changed in there.
            reloadQuietly();
          }}
        />
      )}
      {editing && <CookedSheet key={editing.mealId} meal={editing} actions={editActions} onClose={() => setEditing(null)} />}
    </div>
  );
}
