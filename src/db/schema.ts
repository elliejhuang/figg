import {
  pgTable,
  serial,
  text,
  integer,
  real,
  boolean,
  timestamp,
  index,
  primaryKey,
  date,
  jsonb,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import type { MealVariant } from "@/lib/plan/types";

/**
 * Everyone who can use this Figg. A row is an invite until `joinedAt` is set, and nobody can sign in without one.
 * Everything a person makes hangs off recipes, lists, groceries, plans and learned ingredients, which carry `ownerId`.
 */
export const people = pgTable("people", {
  id: serial("id").primaryKey(),
  // Lowercase. Null only on the first person until accounts are switched on.
  email: text("email").unique(),
  name: text("name"),
  canInvite: boolean("can_invite").default(false).notNull(),
  invitedById: integer("invited_by_id").references((): AnyPgColumn => people.id, { onDelete: "set null" }),
  invitedAt: timestamp("invited_at").defaultNow().notNull(),
  joinedAt: timestamp("joined_at"),
  // Limits on sign-in codes: when the last one went out, and wrong tries since.
  codeSentAt: timestamp("code_sent_at"),
  codeTries: integer("code_tries").default(0).notNull(),
});

/** One signed-in device. Only a hash of its cookie is kept, so a copy of this table can't sign anyone in. */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    personId: integer("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (t) => [index("sessions_person_idx").on(t.personId)],
);

/** How often each person has used Claude inside Figg this month, since one key pays for everyone. */
export const aiUse = pgTable(
  "ai_use",
  {
    personId: integer("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    month: text("month").notNull(), // "2026-12"
    kind: text("kind").notNull(), // "read" | "ask"
    count: integer("count").default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.personId, t.month, t.kind] })],
);

export const recipes = pgTable(
  "recipes",
  {
    id: serial("id").primaryKey(),
    // Whose it is. No default here on purpose: forgetting it should fail the type check, not land in someone else's Figg.
    ownerId: integer("owner_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    imageUrl: text("image_url"),
    sourceUrl: text("source_url"),
    sourceName: text("source_name"),
    servings: integer("servings").default(4).notNull(),
    prepMinutes: integer("prep_minutes"),
    cookMinutes: integer("cook_minutes"),
    tags: text("tags").array().default([]).notNull(),
    // Free text, not a step list. Imported recipes seed it from whatever the
    // source published; mostly it stays short or empty.
    method: text("method"),
    notes: text("notes"),
    isFavorite: boolean("is_favorite").default(false).notNull(),
    // Any of "breakfast" | "main" | "snack" — the parts of the day Today
    // offers it in. Lunch and dinner share one pool. Empty means not sorted.
    mealPeriods: text("meal_periods").array().default([]).notNull(),
    // Where the round crop of the cover photo sits: a focus point in percent
    // of the image (50/50 is the centre) and a zoom (1 = just fills the circle).
    photoFocusX: real("photo_focus_x").default(50).notNull(),
    photoFocusY: real("photo_focus_y").default(50).notNull(),
    photoZoom: real("photo_zoom").default(1).notNull(),
    // The plate picked for it (lib/plates.ts). Null means the one it's dealt.
    plate: text("plate"),
    // (The "kind" column — recipe vs formula — is still in the database but no
    // longer read: every recipe is an ingredient list, and any ingredient can
    // carry swaps. Drop it once no deployed build selects it.)

    // Set when this recipe was forked from another one in the box. The
    // original stays untouched, so "my version" and "what the site said" can
    // both exist and be compared.
    forkedFromId: integer("forked_from_id"),
    // What you changed and why — the running story of making it yours.
    adaptationNote: text("adaptation_note"),

    // Per-serving nutrition. Null means "unknown", which the UI renders
    // differently from a real zero.
    calories: real("calories"),
    proteinG: real("protein_g"),
    carbsG: real("carbs_g"),
    fatG: real("fat_g"),
    fiberG: real("fiber_g"),
    sugarG: real("sugar_g"),
    sodiumMg: real("sodium_mg"),
    // "imported" | "manual" | "estimated"
    nutritionSource: text("nutrition_source"),

    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("recipes_title_idx").on(t.title), index("recipes_owner_idx").on(t.ownerId)],
);

export const ingredients = pgTable(
  "ingredients",
  {
    id: serial("id").primaryKey(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    // The line exactly as written, so we never lose the author's phrasing.
    raw: text("raw").notNull(),
    // Parsed pieces, used for scaling and grocery aggregation. Any of these
    // can be null when the line doesn't parse cleanly ("salt to taste").
    quantity: real("quantity"),
    unit: text("unit"),
    name: text("name"),
    note: text("note"),
    // Section header like "For the sauce" groups the lines under it.
    section: text("section"),
    // Which slot of the formula this line fills ("Base", "Protein"). Lines
    // sharing a slot are alternatives; any number of them can be `selected`, and
    // only selected lines count toward nutrition and groceries.
    slot: text("slot"),
    selected: boolean("selected").default(true).notNull(),
    // Hand-entered nutrition for this line (the full recipe's worth of it,
    // not per serving — the same basis the food-lookup path totals before
    // dividing by servings), set when the nutrition table has no match.
    // Always written together as one entry, never merged with an estimate.
    caloriesOverride: real("calories_override"),
    proteinOverride: real("protein_override"),
    carbsOverride: real("carbs_override"),
    fatOverride: real("fat_override"),
    fiberOverride: real("fiber_override"),
    sugarOverride: real("sugar_override"),
  },
  (t) => [index("ingredients_recipe_idx").on(t.recipeId)],
);

/**
 * An ingredient's nutrition, taught once from a hand-entered override and
 * reused for every future line that names it — no matter which recipe or how
 * much of it. Stored per one base unit (a gram, a milliliter, or — for
 * countable ingredients, which don't convert — the exact unit the lesson was
 * taught in) so it scales to whatever quantity a new line calls for.
 */
export const learnedIngredients = pgTable("learned_ingredients", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  // Normalized (trimmed, lowercased) ingredient name — the reuse key.
  name: text("name").notNull(),
  unitFamily: text("unit_family").notNull(), // "weight" | "volume" | "count"
  // Only meaningful for "count": counts don't convert across units, so reuse
  // requires the exact unit the lesson was taught in.
  unitLabel: text("unit_label"),
  caloriesPerBase: real("calories_per_base"),
  proteinPerBase: real("protein_per_base"),
  carbsPerBase: real("carbs_per_base"),
  fatPerBase: real("fat_per_base"),
  fiberPerBase: real("fiber_per_base"),
  sugarPerBase: real("sugar_per_base"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("learned_ingredients_owner_name_idx").on(t.ownerId, t.name)]);

export const photos = pgTable(
  "photos",
  {
    id: serial("id").primaryKey(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    // Path within the storage bucket, kept so the file can be deleted later.
    storagePath: text("storage_path").notNull(),
    url: text("url").notNull(),
    caption: text("caption"),
    position: integer("position").notNull().default(0),
    // The one that represents the recipe in lists and cards.
    isCover: boolean("is_cover").default(false).notNull(),
    // The time it was made that this shows, so making a dish again gets its own picture. Null: the recipe in general.
    planMealId: integer("plan_meal_id").references((): AnyPgColumn => planMeals.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("photos_recipe_idx").on(t.recipeId), index("photos_plan_meal_idx").on(t.planMealId)],
);

/**
 * A named collection of recipes.
 *
 * Filing them and choosing what to cook turned out to be the same act, so
 * there's one concept rather than folders and a separate shelf. Exactly one
 * list is `isDefault` — "To Make" — and it's the one the grocery list is built
 * from. Separate from `recipes.tags`, which is whatever the source site
 * published and is nobody's idea of a filing system.
 */
export const lists = pgTable("lists", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isDefault: boolean("is_default").default(false).notNull(),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const listMembers = pgTable(
  "list_recipes",
  {
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    listId: integer("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.recipeId, t.listId] }),
    index("list_recipes_list_idx").on(t.listId),
  ],
);

/**
 * A shopping list. Exactly one is `isAuto`, rebuilt from the plan whenever the
 * plan changes; the rest are yours to make and delete.
 */
export const groceryLists = pgTable("grocery_lists", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isAuto: boolean("is_auto").default(false).notNull(),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const groceryItems = pgTable(
  "grocery_items",
  {
    id: serial("id").primaryKey(),
    listId: integer("list_id")
      .notNull()
      .references(() => groceryLists.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    quantity: real("quantity"),
    unit: text("unit"),
    checked: boolean("checked").default(false).notNull(),
    position: integer("position").notNull().default(0),
    // Free text like "2 recipes" or the original lines, for provenance.
    detail: text("detail"),
    // True when you typed it in yourself rather than it coming from the plan,
    // which is what protects it from being wiped on regenerate.
    isManual: boolean("is_manual").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("grocery_list_idx").on(t.listId)],
);

/** One row per time you actually made something — the "22× made" count. */
export const cooks = pgTable(
  "cooks",
  {
    id: serial("id").primaryKey(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    cookedAt: timestamp("cooked_at").defaultNow().notNull(),
  },
  (t) => [index("cooks_recipe_idx").on(t.recipeId)],
);

/** One imported weekly plan from Claude (format recipe-box/week@1). */
export const planWeeks = pgTable("plan_weeks", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id").notNull().references(() => people.id, { onDelete: "cascade" }),
  weekOf: date("week_of", { mode: "string" }).notNull(),
  targets: jsonb("targets").$type<{ calories?: number; protein_g?: number; fat_g?: number; fiber_g?: number }>()
    .default({})
    .notNull(),
  notes: text("notes"),
  // The pasted reply, kept so a bad import can be looked at or redone.
  raw: text("raw").notNull(),
  groceryListId: integer("grocery_list_id").references(() => groceryLists.id, { onDelete: "set null" }),
  // Holds the meals made without a plan ("I made this"). Never the current week. At most one per person.
  isLog: boolean("is_log").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("plan_weeks_one_log").on(t.ownerId).where(sql`is_log`)]);

/** Whether a dish should be planned again, when that was said outright. Without a row, its stars decide (lib/plan/checkin). */
export const dishVerdicts = pgTable(
  "dish_verdicts",
  {
    ownerId: integer("owner_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    dishKey: text("dish_key").notNull(), // lib/dish-key, because one dish can have several recipes
    title: text("title").notNull(),
    verdict: text("verdict").$type<"again" | "no">().notNull(),
    reasons: jsonb("reasons").$type<string[]>().default([]).notNull(),
    note: text("note").default("").notNull(),
    until: date("until", { mode: "string" }), // muted until this day; the verdict is what comes after
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.ownerId, t.dishKey] })],
);

/** What she wrote on Plan next week, one row per day she copied it for Claude, so writing the next week's doesn't lose it. */
export const weekNotes = pgTable(
  "week_notes",
  {
    id: serial("id").primaryKey(),
    ownerId: integer("owner_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    writtenOn: date("written_on", { mode: "string" }).notNull(),
    how: text("how").default("").notNull(),
    leftovers: text("leftovers").default("").notNull(),
    notes: text("notes").default("").notNull(),
  },
  (t) => [uniqueIndex("week_notes_owner_day_idx").on(t.ownerId, t.writtenOn)],
);

/**
 * One card in the deck. Claude's alternates are rows too (status
 * "alternate", alternate_of → the meal), so swapping one in is a status
 * change, and every row has a real recipe behind it for cook mode.
 */
export const planMeals = pgTable(
  "plan_meals",
  {
    id: serial("id").primaryKey(),
    weekId: integer("week_id")
      .notNull()
      .references(() => planWeeks.id, { onDelete: "cascade" }),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    planKey: text("plan_key").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    period: text("period").notNull(),
    position: integer("position").notNull().default(0),
    title: text("title").notNull(),
    servings: real("servings").default(1).notNull(),
    minutes: integer("minutes"),
    leftoverOfKey: text("leftover_of_key"),
    // queued | done | skipped | swapped | alternate
    status: text("status").default("queued").notNull(),
    alternateOf: integer("alternate_of"),
    // Where a swapped-out meal went, so undo can put it back.
    swappedTo: integer("swapped_to"),
    actedAt: timestamp("acted_at"),
    // Claude's per-serving numbers at import, kept even if the recipe is edited.
    calories: real("calories"),
    proteinG: real("protein_g"),
    carbsG: real("carbs_g"),
    fatG: real("fat_g"),
    fiberG: real("fiber_g"),
    note: text("note"),
    // What's different from the recipe this time ("+ oranges"). Null means it's the recipe as saved.
    variant: jsonb("variant").$type<MealVariant>(),
    rating: integer("rating"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("plan_meals_week_idx").on(t.weekId, t.date, t.position)],
);

/* Friends. Nothing reads or writes these unless accounts are on and someone is signed in (lib/friends). */

/** Whose meals fill someone's feed. One tap, no approval (Ellie, Dec 27). */
export const follows = pgTable(
  "follows",
  {
    followerId: integer("follower_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    followedId: integer("followed_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.followedId] }), index("follows_followed_idx").on(t.followedId)],
);

export const mealLikes = pgTable(
  "meal_likes",
  {
    mealId: integer("meal_id").notNull().references(() => planMeals.id, { onDelete: "cascade" }),
    personId: integer("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.mealId, t.personId] }), index("meal_likes_person_idx").on(t.personId)],
);

export const mealComments = pgTable(
  "meal_comments",
  {
    id: serial("id").primaryKey(),
    mealId: integer("meal_id").notNull().references(() => planMeals.id, { onDelete: "cascade" }),
    personId: integer("person_id").notNull().references(() => people.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("meal_comments_meal_idx").on(t.mealId, t.id), index("meal_comments_person_idx").on(t.personId)],
);

/** The photo and plate others see. The photo is small and kept here, not in public storage, so only signed-in people can load it. */
export const faces = pgTable("faces", {
  personId: integer("person_id").primaryKey().references(() => people.id, { onDelete: "cascade" }),
  fig: text("fig"), // the colours picked on Edit profile, as JSON (lib/profile-fig)
  plate: text("plate"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(), // tells an older phone that a newer one changed it
});

export const recipesRelations = relations(recipes, ({ many }) => ({
  ingredients: many(ingredients),
  photos: many(photos),
  members: many(listMembers),
}));

export const ingredientsRelations = relations(ingredients, ({ one }) => ({
  recipe: one(recipes, {
    fields: [ingredients.recipeId],
    references: [recipes.id],
  }),
}));

export const photosRelations = relations(photos, ({ one }) => ({
  recipe: one(recipes, { fields: [photos.recipeId], references: [recipes.id] }),
}));

export const listsRelations = relations(lists, ({ many }) => ({
  members: many(listMembers),
}));

export const listMembersRelations = relations(listMembers, ({ one }) => ({
  recipe: one(recipes, {
    fields: [listMembers.recipeId],
    references: [recipes.id],
  }),
  list: one(lists, { fields: [listMembers.listId], references: [lists.id] }),
}));

export const groceryListsRelations = relations(groceryLists, ({ many }) => ({
  items: many(groceryItems),
}));

export const groceryItemsRelations = relations(groceryItems, ({ one }) => ({
  list: one(groceryLists, {
    fields: [groceryItems.listId],
    references: [groceryLists.id],
  }),
}));

export type Recipe = typeof recipes.$inferSelect;
export type Ingredient = typeof ingredients.$inferSelect;
export type LearnedIngredient = typeof learnedIngredients.$inferSelect;
export type Photo = typeof photos.$inferSelect;
export type RecipeList = typeof lists.$inferSelect;
export type GroceryList = typeof groceryLists.$inferSelect;
export type GroceryItem = typeof groceryItems.$inferSelect;
export type PlanWeekRow = typeof planWeeks.$inferSelect;
export type PlanMealRow = typeof planMeals.$inferSelect;
export type Person = typeof people.$inferSelect;
