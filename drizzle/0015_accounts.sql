-- Accounts, by invite only. Run this BEFORE the code that needs it goes live: the old code keeps working, because every
-- new owner column falls back to person 1, who already has everything. 0016 takes that fallback away afterwards.
CREATE TABLE IF NOT EXISTS "people" (
  "id" serial PRIMARY KEY NOT NULL,
  "email" text UNIQUE,
  "name" text,
  "can_invite" boolean DEFAULT false NOT NULL,
  "invited_by_id" integer REFERENCES "people"("id") ON DELETE SET NULL,
  "invited_at" timestamp DEFAULT now() NOT NULL,
  "joined_at" timestamp,
  "code_sent_at" timestamp,
  "code_tries" integer DEFAULT 0 NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sessions" (
  "token_hash" text PRIMARY KEY NOT NULL,
  "person_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "expires_at" timestamp NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sessions_person_idx" ON "sessions" ("person_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_use" (
  "person_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "month" text NOT NULL,
  "kind" text NOT NULL,
  "count" integer DEFAULT 0 NOT NULL,
  PRIMARY KEY ("person_id", "month", "kind")
);--> statement-breakpoint
ALTER TABLE "people" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_use" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO "people" ("id", "can_invite", "joined_at") VALUES (1, true, now()) ON CONFLICT DO NOTHING;--> statement-breakpoint
SELECT setval(pg_get_serial_sequence('people', 'id'), (SELECT max("id") FROM "people"));--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN IF NOT EXISTS "owner_id" integer DEFAULT 1 NOT NULL REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "owner_id" integer DEFAULT 1 NOT NULL REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "grocery_lists" ADD COLUMN IF NOT EXISTS "owner_id" integer DEFAULT 1 NOT NULL REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "plan_weeks" ADD COLUMN IF NOT EXISTS "owner_id" integer DEFAULT 1 NOT NULL REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "learned_ingredients" ADD COLUMN IF NOT EXISTS "owner_id" integer DEFAULT 1 NOT NULL REFERENCES "people"("id") ON DELETE CASCADE;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recipes_owner_idx" ON "recipes" ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "learned_ingredients_owner_name_idx" ON "learned_ingredients" ("owner_id", "name");
