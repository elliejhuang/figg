-- What was written on Plan next week, kept each time it's copied for Claude. Only adds an empty table; run it before the code that uses it goes live.
CREATE TABLE IF NOT EXISTS "week_notes" (
  "id" serial PRIMARY KEY NOT NULL,
  "owner_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "written_on" date NOT NULL,
  "how" text DEFAULT '' NOT NULL,
  "leftovers" text DEFAULT '' NOT NULL,
  "notes" text DEFAULT '' NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "week_notes_owner_day_idx" ON "week_notes" ("owner_id", "written_on");--> statement-breakpoint
ALTER TABLE "week_notes" ENABLE ROW LEVEL SECURITY;
