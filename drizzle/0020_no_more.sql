-- "Don't give me this again" and "See again", one per dish. A new table, so the app before this one doesn't notice it.
CREATE TABLE IF NOT EXISTS "dish_verdicts" (
  "owner_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "dish_key" text NOT NULL,
  "title" text NOT NULL,
  "verdict" text NOT NULL,
  "reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "note" text DEFAULT '' NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  PRIMARY KEY ("owner_id", "dish_key"),
  CONSTRAINT "dish_verdicts_verdict" CHECK ("verdict" IN ('again', 'no'))
);--> statement-breakpoint
ALTER TABLE "dish_verdicts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- "I made this" without a plan: the meal goes in a week of its own that never counts as the plan. One per person.
ALTER TABLE "plan_weeks" ADD COLUMN IF NOT EXISTS "is_log" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "plan_weeks_one_log" ON "plan_weeks" ("owner_id") WHERE "is_log";
