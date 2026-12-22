-- Word-by-word alignment (77,430 verified words) now ships with the web app.
ALTER TABLE "UserPreference" ALTER COLUMN "wordByWordEnabled" SET DEFAULT true;
UPDATE "UserPreference" SET "wordByWordEnabled" = true;
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "bismillahOnLoad" BOOLEAN NOT NULL DEFAULT true;

-- Quiz defaults: remember the learner's passage/scope, length and difficulty.
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "quizScope" TEXT NOT NULL DEFAULT 'auto';
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "quizSurah" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "quizJuz" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "quizFromSurah" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "quizToSurah" INTEGER NOT NULL DEFAULT 114;
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "quizLength" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "UserPreference" ADD COLUMN IF NOT EXISTS "quizDifficulty" TEXT NOT NULL DEFAULT 'beginner';

-- HifzPlan.scopeJson now also carries the cadence; existing rows keep their array shape
-- and are interpreted as daily by the API.
