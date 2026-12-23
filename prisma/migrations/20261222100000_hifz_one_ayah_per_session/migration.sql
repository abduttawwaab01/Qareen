-- One ayah per Hifz passage and per memorization session.
-- Split any existing multi-ayah passages into one row per ayah, preserving
-- pacing (dueDate) and plan linkage.

INSERT INTO "HifzPassage" (
  "id", "userId", "planId", "surahId", "fromAyah", "toAyah",
  "status", "needsRevision", "confidence", "ease", "intervalDays",
  "dueDate", "lastReviewedAt", "timesReviewed", "lapseCount"
)
SELECT
  p."id" || '-' || a."n"::text,
  p."userId", p."planId", p."surahId", a."n", a."n",
  'NEW', false, p."confidence", p."ease", 0,
  p."dueDate", NULL, 0, 0
FROM "HifzPassage" p
CROSS JOIN LATERAL generate_series(p."fromAyah", p."toAyah") AS a("n")
WHERE p."toAyah" > p."fromAyah"
ON CONFLICT ("userId", "surahId", "fromAyah", "toAyah") DO NOTHING;

-- Keep review history attached to the first ayah of the former grouped passage.
UPDATE "ReviewLog" rl
SET "passageId" = p."id" || '-' || p."fromAyah"::text
FROM "HifzPassage" p
WHERE rl."passageId" = p."id" AND p."toAyah" > p."fromAyah";

DELETE FROM "HifzPassage" WHERE "toAyah" > "fromAyah";

-- Active focus locks referenced grouped passage IDs; clear them gracefully.
UPDATE "HifzFocusLock"
SET "queueJson" = '[]', "completedJson" = '[]', "currentIndex" = 0,
    "clearedAt" = NOW(), "clearReason" = 'One ayah per session upgrade'
WHERE "clearedAt" IS NULL;
