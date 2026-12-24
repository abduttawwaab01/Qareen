-- Store word-by-word recitation check outcomes on Hifz review logs.
ALTER TABLE "ReviewLog"
  ADD COLUMN "reciteScore" DOUBLE PRECISION,
  ADD COLUMN "recitePassed" BOOLEAN,
  ADD COLUMN "reciteMistakes" INTEGER,
  ADD COLUMN "reciteWrongCount" INTEGER,
  ADD COLUMN "reciteSkippedCount" INTEGER,
  ADD COLUMN "reciteMode" TEXT,
  ADD COLUMN "reciteTranscript" TEXT;
