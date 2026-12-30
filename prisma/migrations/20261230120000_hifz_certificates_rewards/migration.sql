-- Additive migration: persistent Hifz certificates and in-app reading rewards.
-- No existing tables, rows, or columns are modified or deleted.

CREATE TABLE "HifzCertificate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "surahId" INTEGER,
    "juz" INTEGER,
    "serial" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientEmail" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "orgName" TEXT NOT NULL DEFAULT 'Qareen',
    "ceoName" TEXT NOT NULL DEFAULT '',
    "ceoTitle" TEXT NOT NULL DEFAULT '',
    "signerName" TEXT NOT NULL DEFAULT '',
    "signerTitle" TEXT NOT NULL DEFAULT '',
    "signatureUrl" TEXT NOT NULL DEFAULT '',
    "footerNote" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "HifzCertificate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReadingReward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rewardKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "xp" INTEGER NOT NULL DEFAULT 0,
    "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadingReward_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HifzCertificate_serial_key" ON "HifzCertificate"("serial");
CREATE UNIQUE INDEX "HifzCertificate_userId_kind_scopeKey_key" ON "HifzCertificate"("userId", "kind", "scopeKey");
CREATE INDEX "HifzCertificate_userId_issuedAt_idx" ON "HifzCertificate"("userId", "issuedAt");
CREATE INDEX "HifzCertificate_serial_idx" ON "HifzCertificate"("serial");

CREATE UNIQUE INDEX "ReadingReward_userId_rewardKey_key" ON "ReadingReward"("userId", "rewardKey");
CREATE INDEX "ReadingReward_userId_earnedAt_idx" ON "ReadingReward"("userId", "earnedAt");

ALTER TABLE "HifzCertificate" ADD CONSTRAINT "HifzCertificate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReadingReward" ADD CONSTRAINT "ReadingReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
