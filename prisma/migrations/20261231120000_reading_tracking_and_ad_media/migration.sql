-- Additive migration: per-surah reading progress/time, daily reading seconds,
-- and image/video media links for sponsored campaigns. No data is dropped.

ALTER TABLE "DailyActivity" ADD COLUMN "secondsRead" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "AdCampaign" ADD COLUMN "mediaUrl" TEXT;
ALTER TABLE "AdCampaign" ADD COLUMN "mediaType" TEXT;

-- Preserve existing image links as the new media link.
UPDATE "AdCampaign" SET "mediaUrl" = "imageUrl" WHERE "mediaUrl" IS NULL AND "imageUrl" IS NOT NULL;

CREATE TABLE "SurahReadingProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "surahId" INTEGER NOT NULL,
    "lastAyah" INTEGER NOT NULL DEFAULT 1,
    "seenAyahsJson" TEXT NOT NULL DEFAULT '[]',
    "secondsSpent" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurahReadingProgress_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SurahReadingProgress_userId_surahId_key" ON "SurahReadingProgress"("userId", "surahId");
CREATE INDEX "SurahReadingProgress_userId_lastReadAt_idx" ON "SurahReadingProgress"("userId", "lastReadAt");

ALTER TABLE "SurahReadingProgress" ADD CONSTRAINT "SurahReadingProgress_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
