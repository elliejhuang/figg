-- A dish with a day here is muted: not planned before it. After that its verdict counts again, or nothing if that was "no".
ALTER TABLE "dish_verdicts" ADD COLUMN IF NOT EXISTS "until" date;
