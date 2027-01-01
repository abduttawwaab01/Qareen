import { randomUUID } from "crypto"
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson, todayKey } from "@/lib/server-utils"
import { syncReadingRewards } from "@/lib/rewards"
import { isSurahComplete, mergeSeenAyahs, parseSeenAyahs } from "@/lib/reading-progress"

function validSurah(surahId: unknown): surahId is number {
  return Number.isInteger(surahId) && (surahId as number) >= 1 && (surahId as number) <= 114
}

async function surahAyahCount(surahId: number): Promise<number> {
  return db.ayah.count({ where: { surahId } })
}

function progressDTO(p: {
  surahId: number; lastAyah: number; seenAyahsJson: string; secondsSpent: number
  startedAt: Date; lastReadAt: Date; completedAt: Date | null; updatedAt: Date
} | null, ayahCount: number) {
  if (!p) return null
  const seen = parseSeenAyahs(p.seenAyahsJson)
  return {
    surahId: p.surahId,
    lastAyah: p.lastAyah,
    seenAyahs: seen,
    seenCount: seen.length,
    ayahCount,
    secondsSpent: p.secondsSpent,
    startedAt: p.startedAt,
    lastReadAt: p.lastReadAt,
    completedAt: p.completedAt,
    completed: !!p.completedAt,
    updatedAt: p.updatedAt,
  }
}

type ProgressRow = {
  lastAyah: number
  seenAyahsJson: string
  secondsSpent: number
  startedAt: Date
  lastReadAt: Date
  completedAt: Date | null
  updatedAt: Date
}

type ProgressMutation = {
  lastAyah: number
  seenAyahsJson: string
  completedAt: Date | null
  secondsSpent: number
}

/**
 * Serialize all mutations of a user's surah progress with a row lock, so a
 * debounced position save and a periodic time/seen flush can never overwrite
 * each other's seen-ayah list or completion timestamp.
 */
async function mutateSurahProgress(
  userId: string,
  surahId: number,
  mutate: (existing: ProgressRow) => ProgressMutation,
) {
  return db.$transaction(async (tx) => {
    const now = new Date()
    await tx.$executeRaw`
      INSERT INTO "SurahReadingProgress" ("id", "userId", "surahId", "updatedAt")
      VALUES (${randomUUID()}, ${userId}, ${surahId}, ${now})
      ON CONFLICT ("userId", "surahId") DO NOTHING
    `
    const rows = await tx.$queryRaw<ProgressRow[]>`
      SELECT "lastAyah", "seenAyahsJson", "secondsSpent", "startedAt", "lastReadAt", "completedAt", "updatedAt"
      FROM "SurahReadingProgress"
      WHERE "userId" = ${userId} AND "surahId" = ${surahId}
      FOR UPDATE
    `
    const existing = rows[0]
    if (!existing) throw new Error("Reading progress row could not be created")
    const next = mutate(existing)
    return tx.surahReadingProgress.update({
      where: { userId_surahId: { userId, surahId } },
      data: {
        lastAyah: next.lastAyah,
        seenAyahsJson: next.seenAyahsJson,
        completedAt: next.completedAt,
        secondsSpent: next.secondsSpent,
        lastReadAt: new Date(),
      },
    })
  })
}

/** Saved reading position and per-surah progress. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const raw = new URL(req.url).searchParams.get("surahId")
    const surahId = raw ? Number(raw) : null
    const [reading, surah] = await Promise.all([
      db.readingProgress.findUnique({ where: { userId: user.id } }),
      validSurah(surahId)
        ? db.surahReadingProgress.findUnique({ where: { userId_surahId: { userId: user.id, surahId } } })
        : Promise.resolve(null),
    ])
    const ayahCount = validSurah(surahId) ? await surahAyahCount(surahId) : 0
    return ok({
      lastRead: reading ? { surahId: reading.lastSurahId, ayah: reading.lastAyah, updatedAt: reading.updatedAt } : null,
      surah: validSurah(surahId) ? progressDTO(surah, ayahCount) : null,
    })
  } catch (err) {
    return handleError(err)
  }
}

/** Last-read position (per user + per surah). Never resets completion or time. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { surahId, ayahNumber } = await readJson<{ surahId: number; ayahNumber: number }>(req)
    if (!validSurah(surahId) || !Number.isInteger(ayahNumber) || ayahNumber < 1) {
      return fail("Invalid position")
    }
    const ayahCount = await surahAyahCount(surahId)
    if (ayahCount > 0 && ayahNumber > ayahCount) return fail("Invalid position")

    await db.readingProgress.upsert({
      where: { userId: user.id },
      create: { userId: user.id, lastSurahId: surahId, lastAyah: ayahNumber },
      update: { lastSurahId: surahId, lastAyah: ayahNumber },
    })

    const saved = await mutateSurahProgress(user.id, surahId, (existing) => {
      const seen = mergeSeenAyahs(parseSeenAyahs(existing.seenAyahsJson), [ayahNumber], ayahCount)
      const completedAt = existing.completedAt ?? (isSurahComplete(seen, ayahCount) ? new Date() : null)
      return {
        lastAyah: ayahNumber,
        seenAyahsJson: JSON.stringify(seen),
        completedAt,
        secondsSpent: existing.secondsSpent,
      }
    })
    return ok({ saved: true, surah: progressDTO(saved, ayahCount) })
  } catch (err) {
    return handleError(err)
  }
}

/**
 * Reading activity ledger. Accepts active elapsed seconds, viewed ayahs and
 * backward-compatible ayahRead/minutesRead fields. Seconds are stored exactly;
 * whole minutes are derived from accumulated seconds.
 */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{
      surahId?: number
      elapsedSeconds?: number
      seenAyahs?: unknown
      ayahRead?: number
      minutesRead?: number
      dateKey?: string
    }>(req)

    const ayahRead = Math.max(0, Math.min(6236, Math.floor(Number(body.ayahRead) || 0)))
    const legacyMinutes = Math.max(0, Math.min(1440, Math.floor(Number(body.minutesRead) || 0)))
    const elapsedSeconds = Math.max(0, Math.min(3600, Math.floor(Number(body.elapsedSeconds) || 0)))
    const date = typeof body.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey) ? body.dateKey : todayKey()
    let progress: ReturnType<typeof progressDTO> = null

    if (validSurah(body.surahId)) {
      const surahId = body.surahId
      const ayahCount = await surahAyahCount(surahId)
      const saved = await mutateSurahProgress(user.id, surahId, (existing) => {
        const seen = mergeSeenAyahs(parseSeenAyahs(existing.seenAyahsJson), body.seenAyahs, ayahCount)
        const completedAt = existing.completedAt ?? (isSurahComplete(seen, ayahCount) ? new Date() : null)
        return {
          lastAyah: existing.lastAyah,
          seenAyahsJson: JSON.stringify(seen),
          completedAt,
          secondsSpent: existing.secondsSpent + elapsedSeconds,
        }
      })
      progress = progressDTO(saved, ayahCount)
    }

    // Daily ledger: exact seconds plus derived whole minutes and legacy fields.
    if (ayahRead > 0 || elapsedSeconds > 0 || legacyMinutes > 0) {
      const existing = await db.dailyActivity.findUnique({ where: { userId_date: { userId: user.id, date } } })
      const oldSeconds = existing?.secondsRead ?? 0
      const newSeconds = oldSeconds + elapsedSeconds
      const derivedMinutes = Math.floor(newSeconds / 60) - Math.floor(oldSeconds / 60)
      const incrementMinutes = legacyMinutes + derivedMinutes
      if (existing) {
        await db.dailyActivity.update({
          where: { id: existing.id },
          data: {
            ...(ayahRead > 0 ? { ayahRead: { increment: ayahRead } } : {}),
            ...(elapsedSeconds > 0 ? { secondsRead: { increment: elapsedSeconds } } : {}),
            ...(incrementMinutes > 0 ? { minutesRead: { increment: incrementMinutes } } : {}),
          },
        })
      } else {
        await db.dailyActivity.create({
          data: { userId: user.id, date, ayahRead, secondsRead: elapsedSeconds, minutesRead: incrementMinutes },
        })
      }
    }

    // Reading milestones are celebrated in-app only; they never issue certificates.
    let newlyUnlocked: Awaited<ReturnType<typeof syncReadingRewards>>["newlyUnlocked"] = []
    try {
      newlyUnlocked = (await syncReadingRewards(user.id)).newlyUnlocked
    } catch (err) {
      console.error("[qareen-rewards] reading reward sync failed", err)
    }
    return ok({ saved: true, surah: progress, newlyUnlocked })
  } catch (err) {
    return handleError(err)
  }
}
