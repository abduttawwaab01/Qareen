-- Super-admin managed reciters and their recitations.
CREATE TABLE "CustomReciter" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameArabic" TEXT,
    "style" TEXT NOT NULL DEFAULT 'Murattal',
    "riwayah" TEXT NOT NULL DEFAULT 'Hafs',
    "country" TEXT,
    "source" TEXT NOT NULL DEFAULT 'custom',
    "level" TEXT NOT NULL DEFAULT 'track',
    "urlTemplate" TEXT,
    "coverUrl" TEXT,
    "attribution" TEXT,
    "sourceUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomReciter_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomRecitation" (
    "id" TEXT NOT NULL,
    "reciterId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "surahId" INTEGER,
    "ayahNumber" INTEGER,
    "audioUrl" TEXT,
    "storagePath" TEXT,
    "mimeType" TEXT,
    "durationSec" INTEGER,
    "sourceUrl" TEXT,
    "episodeGuid" TEXT,
    "sortIndex" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustomRecitation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CustomReciter_isActive_idx" ON "CustomReciter"("isActive");
CREATE INDEX "CustomRecitation_reciterId_surahId_idx" ON "CustomRecitation"("reciterId", "surahId");
CREATE UNIQUE INDEX "CustomRecitation_reciterId_episodeGuid_key" ON "CustomRecitation"("reciterId", "episodeGuid");

ALTER TABLE "CustomRecitation" ADD CONSTRAINT "CustomRecitation_reciterId_fkey"
    FOREIGN KEY ("reciterId") REFERENCES "CustomReciter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
