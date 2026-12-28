-- Run this AFTER the accounts code is live, and before anyone else is invited.
-- From here a row without an owner is an error instead of quietly becoming person 1's.
ALTER TABLE "recipes" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "lists" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "grocery_lists" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "plan_weeks" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "learned_ingredients" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
-- Two people can each teach Figg about oats.
ALTER TABLE "learned_ingredients" DROP CONSTRAINT IF EXISTS "learned_ingredients_name_unique";
