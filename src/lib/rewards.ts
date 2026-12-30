// Qareen — in-app reading rewards. Reading milestones celebrate reading inside
// the app only; they never create or influence Hifz certificates.
import { db } from "@/lib/db"

export type ReadingMilestone = {
  key: string
  ayat: number
  title: string
  detail: string
  xp: number
}

export const READING_MILESTONES: ReadingMilestone[] = [
  { key: "read-100", ayat: 100, title: "First 100 ayat", detail: "A steady beginning — 100 ayat read in the Qur'an.", xp: 50 },
  { key: "read-500", ayat: 500, title: "500 ayat read", detail: "Five hundred ayat of reading, alhamdulillah.", xp: 120 },
  { key: "read-1000", ayat: 1000, title: "1,000 ayat read", detail: "One thousand ayat — a beautiful reading habit is taking root.", xp: 250 },
  { key: "read-3000", ayat: 3000, title: "3,000 ayat read", detail: "Three thousand ayat read with consistency.", xp: 500 },
  { key: "read-6236", ayat: 6236, title: "Qur'an reading milestone", detail: "6,236 ayat read — a complete journey through the Qur'an in reading.", xp: 1000 },
]

export type ReadingRewardDTO = {
  id: string | null
  rewardKey: string
  title: string
  detail: string
  xp: number
  earnedAt: string | null
}

export type ReadingRewardsOverview = {
  totalAyatRead: number
  rewards: ReadingRewardDTO[]
  next: { key: string; title: string; ayat: number; remaining: number } | null
}

function milestoneDTO(m: ReadingMilestone, earnedAt: string | null, id: string | null = null): ReadingRewardDTO {
  return { id, rewardKey: m.key, title: m.title, detail: m.detail, xp: m.xp, earnedAt }
}

/**
 * Idempotently records any reading milestones the user has reached.
 * Returns all earned rewards plus any that were just unlocked.
 */
export async function syncReadingRewards(userId: string): Promise<{
  overview: ReadingRewardsOverview
  newlyUnlocked: ReadingRewardDTO[]
}> {
  const [agg, existing] = await Promise.all([
    db.dailyActivity.aggregate({ where: { userId }, _sum: { ayahRead: true } }),
    db.readingReward.findMany({ where: { userId }, orderBy: { earnedAt: "asc" } }),
  ])
  const totalAyatRead = agg._sum.ayahRead ?? 0
  const existingRows = new Map(existing.map((r) => [r.rewardKey, r]))
  const toCreate = READING_MILESTONES.filter((m) => totalAyatRead >= m.ayat && !existingRows.has(m.key))
  if (toCreate.length) {
    await db.readingReward.createMany({
      data: toCreate.map((m) => ({ userId, rewardKey: m.key, title: m.title, detail: m.detail, xp: m.xp })),
      skipDuplicates: true,
    })
  }
  const freshRows = toCreate.length
    ? await db.readingReward.findMany({ where: { userId }, orderBy: { earnedAt: "asc" } })
    : existing
  const freshMap = new Map(freshRows.map((r) => [r.rewardKey, r]))
  const rewards: ReadingRewardDTO[] = READING_MILESTONES.filter((m) => freshMap.has(m.key)).map((m) => {
    const row = freshMap.get(m.key)!
    return milestoneDTO(m, row.earnedAt.toISOString(), row.id)
  })
  const nextMilestone = READING_MILESTONES.find((m) => totalAyatRead < m.ayat)
  return {
    overview: {
      totalAyatRead,
      rewards,
      next: nextMilestone
        ? { key: nextMilestone.key, title: nextMilestone.title, ayat: nextMilestone.ayat, remaining: Math.max(0, nextMilestone.ayat - totalAyatRead) }
        : null,
    },
    newlyUnlocked: toCreate.map((m) => milestoneDTO(m, new Date().toISOString())),
  }
}
