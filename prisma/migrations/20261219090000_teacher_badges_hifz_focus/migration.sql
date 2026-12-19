-- AlterTable
ALTER TABLE "User" ADD COLUMN     "teacherStatus" TEXT NOT NULL DEFAULT 'NONE',
ADD COLUMN     "memberTier" TEXT NOT NULL DEFAULT 'STANDARD',
ADD COLUMN     "teacherBio" TEXT,
ADD COLUMN     "teacherCredentials" TEXT,
ADD COLUMN     "teacherCvUrl" TEXT,
ADD COLUMN     "teacherCertificateUrl" TEXT,
ADD COLUMN     "teacherReviewedAt" TIMESTAMP(3),
ADD COLUMN     "teacherReviewedBy" TEXT,
ADD COLUMN     "teacherReviewNote" TEXT;

-- CreateTable
CREATE TABLE "HifzFocusLock" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "queueJson" TEXT NOT NULL DEFAULT '[]',
    "currentIndex" INTEGER NOT NULL DEFAULT 0,
    "completedJson" TEXT NOT NULL DEFAULT '[]',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "clearedAt" TIMESTAMP(3),
    "clearedBy" TEXT,
    "clearReason" TEXT,

    CONSTRAINT "HifzFocusLock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HifzFocusLock_userId_key" ON "HifzFocusLock"("userId");

-- CreateIndex
CREATE INDEX "HifzFocusLock_userId_updatedAt_idx" ON "HifzFocusLock"("userId", "updatedAt");
