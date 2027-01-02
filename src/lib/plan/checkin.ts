/**
 * The "Your week" check-in: what is stored on the device, and the one text "Copy for Claude" builds.
 * Pure and framework-free, so it can be unit-tested.
 */
import { dishKey } from "@/lib/dish-key";
import { COPY_TITLE } from "./claude-trip";
import { comingUpLines, reviveDays, weekAhead, type Days } from "./coming-up";
import { NEW_DEFAULT, newShareLine, reviveNew } from "./new-share";
import { CLAUDE_PROMPT } from "./prompt";
import { shortName } from "./variant";
import { PERIOD_LABEL, shortDate, type DishVerdict, type PlanPeriod, type SavedNumbers } from "./types";

/** How a recipe's picture is shown. `imageUrl` is the site's own picture, for when there's no photo of hers. */
type Look = { imageUrl?: string | null; plate?: string | null; crop?: { x: number; y: number; zoom: number }; };
/** What a dish's card shows, for a list that only has its name. */
export type DishLook = { recipeId: number; period: PlanPeriod; photoUrl: string | null } & Look;
/** A recipe on the wheel, as the Recipes page has it. */
export type WheelRecipe = { recipeId: number; title: string; periods: string[]; lastMade: string | null; photoUrl: string | null } & Look;
export type MadeMeal = { id: number; date: string; period: PlanPeriod; title: string; /** "+ oranges" */ variant?: string | null; minutes: number | null; rating: number | null; note: string | null; photoUrl: string | null; dish?: string; recipeId?: number; inRotation?: boolean } & Look;

/** A meal's dish: "Leftover chili" goes by the recipe it's leftovers of. */
export const dishOf = (m: { title: string; dish?: string }) => dishKey(m.dish ?? m.title);

/** What she didn't cook: skipped, or swapped (and for what). */
export type MissedMeal = { id: number; date: string; period: PlanPeriod; title: string; swappedFor: string | null; dish?: string; recipeId?: number; photoUrl?: string | null } & Look;
/** One rating she gave, from any week. */
export type Rated = { id?: number; title: string; rating: number; date: string; thisWeek: boolean; period?: PlanPeriod; minutes?: number | null; photoUrl?: string | null };
export type Skip = { title: string; date: string };
/** One time she made (or rated) something, in any week. */
export type HistoryMeal = MadeMeal & { recipeId: number; inRotation: boolean; thisWeek: boolean };
export type LastWeek = { made: MadeMeal[]; missed: MissedMeal[]; targets: string; ratings?: Rated[]; history?: HistoryMeal[]; /** Every meal she skipped, in any week. */ skipped?: Skip[]; wheel?: WheelRecipe[]; saved?: SavedNumbers[]; /** What she said outright about a dish. */ verdicts?: DishVerdict[]; /** Every recipe's picture, by dish. */ looks?: Record<string, DishLook>; /** The Monday of the newest plan. */ weekOf?: string };

/** Feedback r7: one rating per recipe, the latest she gave it, newest first. */
export function latestRatings(all: Rated[]): Rated[] {
  const seen = new Set<string>();
  return [...all].sort((a, b) => b.date.localeCompare(a.date)).filter((r) => !seen.has(dishKey(r.title)) && seen.add(dishKey(r.title)));
}
/** The ratings inside the history, in the shape the copy uses. */
export const ratingsOf = (history: HistoryMeal[]): Rated[] => history.flatMap((h) => (h.rating ? [{ ...h, title: h.dish ?? h.title, rating: h.rating }] : []));

/** One dish in "Recipes I've made": the cook that holds her latest rating, when she last made it, and how many times. */
export type Dish = HistoryMeal & { lastMade: string; times: number };
export function dishes(history: HistoryMeal[]): Dish[] {
  const byDish = new Map<string, HistoryMeal[]>();
  for (const h of [...history].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)) {
    const key = dishKey(h.title);
    byDish.set(key, [...(byDish.get(key) ?? []), h]);
  }
  return [...byDish.values()].map((cooks) => ({ ...(cooks.find((c) => c.rating) ?? cooks[0]), lastMade: cooks[0].date, times: cooks.length }));
}
/**
 * "Recipes I've made" is every recipe she has: the dishes made from a plan, newest first, then the rest of the wheel
 * (Ellie, Dec 27: "it's not showing like my whole wheel. Which I wanted to show"). A dish is listed once.
 */
export function recipeList(history: HistoryMeal[], wheel: WheelRecipe[]): { made: Dish[]; others: WheelRecipe[] } {
  const twins = new Map(wheel.map((r) => [dishKey(r.title), r]));
  const made = dishes(history).map((d) => {
    const twin = twins.get(dishKey(d.title));
    // An older plan's copy of a dish can lack the picture the wheel's one has.
    return d.photoUrl || d.imageUrl || !twin ? d : { ...d, imageUrl: twin.photoUrl ?? twin.imageUrl, plate: twin.plate, crop: twin.crop };
  });
  const had = new Set(made.map((d) => dishKey(d.title)));
  const others = [...twins].filter(([key]) => !had.has(key)).map(([, r]) => r);
  return { made, others: others.sort((a, b) => (b.lastMade ?? "").localeCompare(a.lastMade ?? "") || a.title.localeCompare(b.title)) };
}
export type RecipeList = { made: Dish[]; others: WheelRecipe[]; /** How many she deleted. */ hidden: number };
const mealsOf = (history: HistoryMeal[], key: string) => history.filter((h) => dishKey(h.title) === key).map((h) => h.id);
/**
 * Without the recipes she deleted from the list. Deleting leaves a dish's meals out of the copy too, so Claude doesn't hear
 * about it, and a dish comes back when she makes it again or puts one of its meals back.
 */
export function shownRecipes(history: HistoryMeal[], wheel: WheelRecipe[], s: Pick<CheckinState, "deleted" | "leftOut">): RecipeList {
  const { made, others } = recipeList(history, wheel);
  const gone = ({ title }: { title: string }) => s.deleted.includes(dishKey(title)) && mealsOf(history, dishKey(title)).every((id) => s.leftOut.includes(id));
  const list = { made: made.filter((d) => !gone(d)), others: others.filter((r) => !gone(r)) };
  return { ...list, hidden: made.length + others.length - list.made.length - list.others.length };
}
export function deleteRecipe(s: CheckinState, history: HistoryMeal[], title: string): Pick<CheckinState, "deleted" | "leftOut"> {
  const key = dishKey(title);
  return { deleted: [...new Set([...s.deleted, key])], leftOut: [...new Set([...s.leftOut, ...mealsOf(history, key)])] };
}
export function putBackRecipes(s: CheckinState, history: HistoryMeal[]): Pick<CheckinState, "deleted" | "leftOut"> {
  const back = new Set(s.deleted.flatMap((key) => mealsOf(history, key)));
  return { deleted: [], leftOut: s.leftOut.filter((id) => !back.has(id)) };
}

/** Ratings of meals she left out of the copy don't count, this week or later. */
const counted = (all: Rated[], leftOut: number[]) => latestRatings(all.filter((r) => r.id === undefined || !leftOut.includes(r.id)));
/** Whatever she rated 1 or 2. */
export const disliked = (all: Rated[], leftOut: number[] = []) => counted(all, leftOut).filter((r) => r.rating <= 2);

/**
 * The Menu blacklist, which is every dish not to plan: what she deleted, what she muted until a day, and whatever she rated 1
 * or 2 unless she said she'd have it again. The one place that decides this, for the check-in, what Claude is told, the
 * connector and the swaps. A mute that has run out never gets here (getVerdicts drops it).
 */
export type NoMore = { key: string; title: string; rating: number | null; reasons: string[]; note: string; /** Muted: the day it comes back. */ until?: string | null; /** And to what. */ then?: "again"; /** On the list for its stars alone; she never said so. */ byStars?: boolean };
export function noMore(all: Rated[], verdicts: DishVerdict[] = [], leftOut: number[] = []): NoMore[] {
  const said = new Map(verdicts.map((v) => [v.key, v]));
  const ratingOf = new Map(counted(all, leftOut).map((r) => [dishKey(r.title), r.rating]));
  return [
    ...disliked(all, leftOut).filter((r) => !said.has(dishKey(r.title))).map((r) => ({ key: dishKey(r.title), title: r.title.trim(), rating: r.rating, reasons: [], note: "", byStars: true })),
    ...verdicts.filter((v) => v.verdict === "no").map((v) => ({ key: v.key, title: v.title.trim(), rating: ratingOf.get(v.key) ?? null, reasons: v.reasons, note: v.note, ...(v.until ? { until: v.until, ...(v.then ? { then: v.then } : null) } : null) })),
  ];
}
const noMoreLine = (d: NoMore) => {
  const why = [d.rating && `${d.rating}/5`, ...d.reasons.map((r) => r.toLowerCase().replace("’", "'")), oneLine(d.note) && `"${oneLine(d.note)}"`].filter(Boolean).join(", ");
  return why ? `${d.title} (${why})` : d.title;
};

export type CheckinState = {
  /** Free text by field: "how" and "leftovers". */
  text: Record<string, string>;
  /** Additional notes. */
  notes: string;
  /** Food preferences and foods to avoid. */
  prefs: string;
  avoid: string;
  goals: string[];
  /** One goal in her own words, beside the tiles. */
  otherGoal: string;
  activity: string;
  weight: string;
  /** "auto" follows the date; otherwise the season she picked instead. */
  season: string;
  seasonOn: boolean;
  cycle: string;
  cycleOn: boolean;
  /** How much of next week should be new recipes, 0 to 100. */
  newShare: number;
  /** What she knows about the days ahead. */
  days: Days;
  /** Asks Claude to look at her calendar itself, through its own connector. Figg never sees it. */
  calendar: boolean;
  /** Meals she swiped out of the copy, by id, so they stay out. */
  leftOut: number[];
  /** Dishes she deleted from "Recipes I've made", by dish key. They stay on the wheel. */
  deleted: string[];
};

/** The boxes about the week itself, as they're named on the page. The history keeps these. */
export const WEEK_WORDS = [["how", "How last week went"], ["leftovers", "Leftover ingredients"], ["notes", "Additional notes"]] as const;
export type WeekWords = Record<(typeof WEEK_WORDS)[number][0], string>;
/** What she wrote one week, and the day (YYYY-MM-DD) she copied it for Claude. */
export type WeekNote = WeekWords & { day: string };
export const weekWords = (s: CheckinState): WeekWords => ({ how: (s.text.how ?? "").trim(), leftovers: (s.text.leftovers ?? "").trim(), notes: s.notes.trim() });

/** What was in one box on earlier days, newest first. Words left in it for several weeks show once, under the last of them. */
export function pastWords(all: WeekNote[], key: keyof WeekWords, today: string): { day: string; words: string }[] {
  const filled = all.filter((n) => n.day !== today && n[key]).map((n) => ({ day: n.day, words: n[key] }));
  return filled.filter((n, i) => n.words !== filled[i - 1]?.words);
}

export const GOALS = ["Lose fat", "Build muscle", "More energy", "Maintain", "Eat more plants", "Sleep better", "Gut health", "Try new foods"] as const;
/** What a goal asks of the week's meals, sent to Claude with it, for the ones whose name doesn't say. */
const GOAL_MEANS: Partial<Record<string, string>> = {
  "Eat more plants": "more vegetables, beans, whole grains, nuts and seeds; meat is still fine",
  "Sleep better": "lighter dinners, and no caffeine after lunch",
  "Gut health": "plenty of fiber from different plants, and fermented foods like yogurt or kimchi",
  // How many new dishes is the slider's to say.
  "Try new foods": "an ingredient or two I haven't had lately",
};
export const ACTIVITY = ["Light", "Moderate", "Active", "Intense"] as const;
/** What each level means, shown beside it and sent to Claude with it. */
export const ACTIVITY_MEANS: Record<(typeof ACTIVITY)[number], string> = {
  Light: "1 to 3 workouts a week",
  Moderate: "3 to 5 workouts a week",
  Active: "Hard workouts most days",
  Intense: "Hard training every day",
};
export const SEASONS = ["Winter", "Spring", "Summer", "Autumn"] as const;
export const CYCLE = ["Period", "Follicular", "Ovulation", "Luteal"] as const;
export const AUTO = "auto";

export const EMPTY_STATE: CheckinState = {
  text: {}, notes: "", prefs: "", avoid: "", goals: [], otherGoal: "", activity: "", weight: "",
  season: AUTO, seasonOn: true, cycle: CYCLE[0].toLowerCase(), cycleOn: false, newShare: NEW_DEFAULT, days: {}, calendar: false, leftOut: [], deleted: [],
};

export const STORAGE_KEY = "recipe-box:week-checkin@1";
/** The plate her fig sits on, if she picked one. */
export const PLATE_KEY = "recipe-box:profile-plate@1";
/** The fig she coloured in, and the colour behind her profile. */
export const FIG_KEY = "recipe-box:profile-fig@1";

// Section ids the page used to store; anything else was a section she added herself.
const BUILT_IN = ["last", "how", "leftovers", "this", "media"];

const str = (v: unknown) => (typeof v === "string" ? v : "");
const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

/**
 * Reads what was saved, tolerating missing or odd data. Older saves carried their own section list: it is ignored,
 * except that what she wrote in a section of her own moves into Additional notes (once: the next save drops the list).
 */
export function reviveState(raw: string | null): CheckinState {
  if (!raw) return EMPTY_STATE;
  try {
    const o = record(JSON.parse(raw));
    const text = record(o.text);
    const choice = record(o.choice);
    const carried = (Array.isArray(o.sections) ? o.sections : []).flatMap((entry) => {
      const sec = record(entry);
      const id = str(sec.id);
      if (!id || BUILT_IN.includes(id)) return [];
      const value = [str(text[id]).trim(), str(choice[id]).trim()].filter(Boolean).join(", ");
      return value ? [`${str(sec.name) || "Note"}: ${value}`] : [];
    });
    const phase = CYCLE.map((c) => c.toLowerCase()).find((c) => c === str(o.cycle).toLowerCase());
    return {
      text: { how: str(text.how), leftovers: str(text.leftovers) },
      notes: [str(o.notes), ...carried].filter(Boolean).join("\n"),
      prefs: str(o.prefs),
      avoid: str(o.avoid),
      goals: Array.isArray(o.goals) ? GOALS.filter((g) => (o.goals as unknown[]).includes(g)) : [],
      otherGoal: str(o.otherGoal),
      activity: str(o.activity),
      weight: str(o.weight),
      season: (SEASONS as readonly string[]).includes(str(o.season)) ? str(o.season) : AUTO,
      seasonOn: typeof o.seasonOn === "boolean" ? o.seasonOn : true,
      cycle: phase ?? EMPTY_STATE.cycle,
      cycleOn: typeof o.cycleOn === "boolean" ? o.cycleOn : phase !== undefined,
      newShare: reviveNew(o.newShare),
      days: reviveDays(o.days),
      calendar: o.calendar === true,
      leftOut: Array.isArray(o.leftOut) ? o.leftOut.filter((x): x is number => Number.isInteger(x)) : [],
      deleted: Array.isArray(o.deleted) ? o.deleted.filter((x): x is string => typeof x === "string") : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

/** Northern-hemisphere meteorological seasons, read from the date. */
export function seasonOf(d: Date): string {
  const m = d.getMonth();
  return m === 11 || m <= 1 ? "Winter" : m <= 4 ? "Spring" : m <= 7 ? "Summer" : "Autumn";
}

export const cycleLabel = (value: string) => CYCLE.find((c) => c.toLowerCase() === value) ?? CYCLE[0];

/** The date where she is, YYYY-MM-DD. */
export const localDay = (d: Date) => d.toLocaleDateString("en-CA");

const dayName = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" });

const oneLine = (v: string | undefined) => (v ?? "").trim().replace(/\n+/g, " / ");

export function mealLine(m: MadeMeal) {
  return `${dayName(m.date)} ${PERIOD_LABEL[m.period].toLowerCase()}: ${m.title}${m.variant ? ` (${m.variant})` : ""}${m.rating ? ` — rated ${m.rating}/5` : ""}${oneLine(m.note ?? "") ? ` — "${oneLine(m.note ?? "")}"` : ""}`;
}

const missedLine = (m: MissedMeal) =>
  `${dayName(m.date)} ${PERIOD_LABEL[m.period].toLowerCase()}: ${m.title} — ${m.swappedFor ? `swapped for ${m.swappedFor}` : "skipped"}`;


/** More dishes than this would bury the rest of the message. */
const MAX_HISTORY = 150;
/**
 * Her whole history in one line a dish (Ellie, Dec 31: "a full history ... even if it's condensed"): how often she made it,
 * when last, her latest stars, and how often she skipped it. Nothing she left out or deleted.
 */
export function historyLines(history: HistoryMeal[], skipped: Skip[] = [], s: Pick<CheckinState, "leftOut" | "deleted"> = EMPTY_STATE): string[] {
  // Leftovers count as the dish they're from.
  const counted = history.filter((h) => !s.leftOut.includes(h.id)).map((h) => ({ ...h, title: h.dish ?? h.title }));
  const known = new Map(dishes(counted).map((d) => [dishKey(d.title), d]));
  const skips = new Map<string, Skip[]>();
  for (const k of [...skipped].sort((a, b) => b.date.localeCompare(a.date))) skips.set(dishKey(k.title), [...(skips.get(dishKey(k.title)) ?? []), k]);
  const keys = [...new Set([...known.keys(), ...skips.keys()])].filter((key) => known.has(key) || !s.deleted.includes(key));
  const last = (key: string) => [known.get(key)?.lastMade ?? "", skips.get(key)?.[0].date ?? ""].sort()[1];
  return keys
    .sort((a, b) => last(b).localeCompare(last(a)) || a.localeCompare(b))
    .slice(0, MAX_HISTORY)
    .map((key) => {
      const made = known.get(key);
      const missed = skips.get(key) ?? [];
      const said = [
        made && `${PERIOD_LABEL[made.period].toLowerCase()}, made ${made.times}×, last ${shortDate(made.lastMade)}${made.rating ? `, rated ${made.rating}/5` : ""}`,
        missed.length > 0 && `skipped ${missed.length}×${made ? "" : `, last ${shortDate(missed[0].date)}`}`,
      ].filter(Boolean);
      return `- ${oneLine((made ?? missed[0]).title)}: ${said.join("; ")}`;
    });
}

/** A long list would bury the rest of the message. */
const MAX_SAVED = 80;
/**
 * The recipes Claude can reuse, with Figg's own numbers so it doesn't guess them (Ellie, Dec 28). Not the ones she
 * dislikes, deleted, or left out every time she made them.
 */
export function reusable(s: Pick<CheckinState, "deleted" | "leftOut">, saved: SavedNumbers[], history: HistoryMeal[], ratings: Rated[], verdicts: DishVerdict[] = []): SavedNumbers[] {
  const bad = new Set(noMore(ratings, verdicts, s.leftOut).map((d) => d.key));
  const lastMade = new Map<string, string>();
  for (const h of history) if (h.date > (lastMade.get(dishKey(h.title)) ?? "")) lastMade.set(dishKey(h.title), h.date);
  return saved
    .filter(({ title, known }) => {
      const key = dishKey(title);
      const meals = mealsOf(history, key);
      const leftOut = meals.every((id) => s.leftOut.includes(id));
      return known && !bad.has(key) && !(leftOut && (meals.length > 0 || s.deleted.includes(key)));
    })
    .sort((a, b) => (lastMade.get(dishKey(b.title)) ?? "").localeCompare(lastMade.get(dishKey(a.title)) ?? "") || a.title.localeCompare(b.title))
    .slice(0, MAX_SAVED);
}
/** What's in it, so Claude can change one thing and leave the rest as it is. */
const foods = (r: SavedNumbers) => {
  const names = (r.slots ?? []).flatMap((s) => s.options.filter((o) => o.selected).map((o) => shortName(o.line)));
  return names.length ? `; ${oneLine([...new Set(names)].join(", "))}` : "";
};
const savedLine = (r: SavedNumbers) => `- ${oneLine(r.title)}: ${[r.calories, r.proteinG, r.carbsG, r.fatG, r.fiberG].map((n) => (n === null ? "?" : Math.round(n))).join(" / ")}, makes ${r.servings}${foods(r)}`;

/** Everything Claude gets: each filled field on its own line, the ratings, then the reply-format instructions. */
export function buildCopyText(s: CheckinState, meals: MadeMeal[] | null, today: Date, photos: number, rest: Omit<LastWeek, "made"> = { missed: [], targets: "" }): string {
  const out: string[] = [COPY_TITLE, ""];
  const block = (...lines: (string | false)[]) => {
    const filled = lines.filter((l): l is string => Boolean(l));
    if (filled.length) out.push(...filled, "");
  };
  const field = (label: string, value: string | undefined) => oneLine(value) !== "" && `${label}: ${oneLine(value)}`;

  const lastWeek = [...(meals ?? []).map(mealLine), ...rest.missed.map(missedLine)];
  block("Last week:", ...(lastWeek.length ? lastWeek.map((l) => `- ${l}`) : [meals ? "- nothing logged" : "- couldn't be loaded; ask me about it"]));
  block(field("Last week's daily targets", rest.targets));
  block(field("How last week went", s.text.how));
  block(field("Leftovers to use", s.text.leftovers));
  block(newShareLine(s.newShare));
  block(...comingUpLines(s.days, weekAhead(localDay(today), rest.weekOf), s.calendar));
  // A meal of this week's that she swiped out of the copy stays out of the history too.
  const told = new Set((meals ?? []).map((m) => dishKey(m.title)));
  const rated = counted(rest.ratings ?? [], s.leftOut).filter((r) => !r.thisWeek || told.has(dishKey(r.title)));
  // `rated` has the left-out ones gone already.
  const no = noMore(rated, rest.verdicts);
  const bad = new Set(no.map((d) => d.key));
  const loved = (rest.verdicts ?? []).filter((v) => v.verdict === "again" && !rated.some((r) => r.rating <= 2 && dishKey(r.title) === v.key));
  const line = (rs: Rated[]) => rs.map((r) => `${r.title.trim()} (${r.rating}/5)`).join(", ");
  block(
    field("Recipes I don't like", no.filter((d) => !d.until).map(noMoreLine).join(", ")),
    field("Muted for now", no.filter((d) => d.until).map((d) => `${oneLine(d.title)} (not before ${shortDate(d.until!)})`).join(", ")),
    field("I'd love these again", loved.map((v) => oneLine(v.title)).join(", ")),
    // Its low stars would otherwise say the opposite.
    field("Rated low, but I'd have them again", line(rated.filter((r) => r.rating <= 2 && !bad.has(dishKey(r.title))))),
    field("Rated in earlier weeks", line(rated.filter((r) => r.rating > 2 && !r.thisWeek && !bad.has(dishKey(r.title))).slice(0, 40))),
  );
  const past = historyLines(rest.history ?? [], rest.skipped, s);
  if (past.length) block("My meal history, newest first:", ...past);
  const mine = reusable(s, rest.saved ?? [], rest.history ?? [], rest.ratings ?? [], rest.verdicts);
  if (mine.length) block("My saved recipes, with Figg's numbers per serving (calories / protein g / carbs g / fat g / fiber g), and what's in them:", ...mine.map(savedLine));
  const meaning = ACTIVITY_MEANS[s.activity as (typeof ACTIVITY)[number]];
  const about = [
    field("Goals", [...s.goals.map((g) => (GOAL_MEANS[g] ? `${g} (${GOAL_MEANS[g]})` : g)), s.otherGoal.trim()].filter(Boolean).join(", ")),
    // Last week's targets carry over, so without this an old calorie cut would outlive the goal it was for.
    s.goals.length > 0 && !s.goals.includes("Lose fat") && !s.otherGoal.trim() && "I'm not trying to lose weight: don't plan a calorie deficit, even if last week's targets had one",
    field("Activity level", s.activity && `${s.activity}${meaning ? ` (${meaning.toLowerCase()})` : ""}`),
    s.weight.trim() !== "" && `Weight: ${s.weight.trim()} lb`,
    field("Food preferences", s.prefs),
    field("Foods to avoid", s.avoid),
  ].filter((l): l is string => Boolean(l));
  if (about.length) block("About me:", ...about);
  block(
    s.seasonOn && `Season: ${s.season === AUTO ? seasonOf(today) : s.season}`,
    s.cycleOn && `Cycle phase: ${cycleLabel(s.cycle)}`,
  );
  block(photos > 0 && `Media: ${photos} photo${photos === 1 ? "" : "s"} attached in this chat`);
  block(field("Additional notes", s.notes));
  out.push("Plan my next week from this, and reply in exactly the format below.", "", CLAUDE_PROMPT);
  return out.join("\n");
}
