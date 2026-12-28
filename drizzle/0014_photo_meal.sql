-- Which time a photo was taken: the plan meal it was added to. Empty means it belongs to the recipe in general.
ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "plan_meal_id" integer REFERENCES "plan_meals"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "photos_plan_meal_idx" ON "photos" ("plan_meal_id");--> statement-breakpoint
-- Recipes made once so far: their photo is of that time, and stays with it when the recipe is made again.
UPDATE "photos" p SET "plan_meal_id" = m."id"
FROM (SELECT "recipe_id", min("id") AS "id" FROM "plan_meals" WHERE "status" = 'done' GROUP BY "recipe_id" HAVING count(*) = 1) m
WHERE p."recipe_id" = m."recipe_id" AND p."is_cover" AND p."plan_meal_id" IS NULL;
