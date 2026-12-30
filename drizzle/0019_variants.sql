-- What's different from the saved recipe on one planned day: an ingredient added, swapped or left out. Empty means nothing.
ALTER TABLE "plan_meals" ADD COLUMN IF NOT EXISTS "variant" jsonb;
