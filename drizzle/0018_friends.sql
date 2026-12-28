-- Friends: following, likes, comments, and the photo and plate others see. Only new tables, so the app works the same before
-- and after this runs, and nothing reads them until accounts are switched on. Run it before that.
CREATE TABLE IF NOT EXISTS "follows" (
  "follower_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "followed_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "created_at" timestamp DEFAULT now() NOT NULL,
  PRIMARY KEY ("follower_id", "followed_id"),
  CONSTRAINT "follows_not_self" CHECK ("follower_id" <> "followed_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "follows_followed_idx" ON "follows" ("followed_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "meal_likes" (
  "meal_id" integer NOT NULL REFERENCES "plan_meals"("id") ON DELETE CASCADE,
  "person_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "created_at" timestamp DEFAULT now() NOT NULL,
  PRIMARY KEY ("meal_id", "person_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meal_likes_person_idx" ON "meal_likes" ("person_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "meal_comments" (
  "id" serial PRIMARY KEY NOT NULL,
  "meal_id" integer NOT NULL REFERENCES "plan_meals"("id") ON DELETE CASCADE,
  "person_id" integer NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "body" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meal_comments_meal_idx" ON "meal_comments" ("meal_id", "id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "meal_comments_person_idx" ON "meal_comments" ("person_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "faces" (
  "person_id" integer PRIMARY KEY NOT NULL REFERENCES "people"("id") ON DELETE CASCADE,
  "photo" text,
  "plate" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "follows" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "meal_likes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "meal_comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "faces" ENABLE ROW LEVEL SECURITY;
