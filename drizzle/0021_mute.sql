-- A muted dish is a "no" that runs out: not planned before this day. Without a day, it's for good.
ALTER TABLE "dish_verdicts" ADD COLUMN IF NOT EXISTS "until" date;
