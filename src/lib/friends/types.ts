import type { PlanPeriod } from "@/lib/plan/types";
import type { PlateName } from "@/lib/plates";
import type { ProfileFig } from "@/lib/profile-fig";

/** Someone as others see them. Never their email, notes, goals, weight, activity or food. */
export type Person = { id: number; name: string; fig: ProfileFig; plate: PlateName | null };

export type Crop = { x: number; y: number; zoom: number };

/** One meal someone made, as others see it: no note, and nothing about the plan it came from. */
export type SharedMeal = {
  mealId: number;
  recipeId: number;
  title: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  period: PlanPeriod;
  rating: number | null;
  photoUrl: string | null;
  plate: string | null;
  crop: Crop | null;
};

export type Post = SharedMeal & {
  person: Person;
  /** The viewer's own. */
  mine: boolean;
  likes: number;
  liked: boolean;
  comments: number;
  /** The viewer has a copy of the recipe, or it's theirs. */
  saved: boolean;
};

/** A meal opened: what was cooked, then what people said about it. */
export type OpenedMeal = { post: Post; recipe: SharedRecipe; comments: PostComment[] };
export type PostComment = { id: number; person: Person; body: string; /** ISO time. */ at: string; canDelete: boolean };
export type FoundPerson = Person & { meals: number; following: boolean };
export type Profile = { person: Person; mine: boolean; following: boolean; meals: SharedMeal[] };

export type SharedRecipe = {
  id: number;
  title: string;
  owner: Person;
  mine: boolean;
  /** The viewer's own copy, once they have one. */
  copyId: number | null;
  servings: number;
  prepMinutes: number | null;
  cookMinutes: number | null;
  steps: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  photoUrl: string | null;
  plate: string | null;
  crop: Crop;
  ingredients: { id: number; raw: string; name: string | null; quantity: number | null; unit: string | null; slot: string | null; selected: boolean }[];
};

export const COMMENT_MAX = 500;
