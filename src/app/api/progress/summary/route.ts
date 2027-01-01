import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"
import { getSurahMeta } from "@/lib/corpus"
import { parseSeenAyahs } from "@/lib/reading-progress"
import { syncReadingRewards } from "@/lib/rewards"

/**
 * Learning analytics: daily ledger (28 days), streak, hifz status distribution,
 * quiz accuracy, tajweed completion. Reading ≠ studying ≠ memorizing ≠ recall —
 * each is tracked separately.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const since = new Date(Date.now() - 27 * 24 * 3600 * 1000).toISOString().slice(0, 10)
    const [activity, passages, attempts, lessons, prefs, reading, surahProgress, surahMeta] = await Promise.all([
      db.dailyActivity.findMany({ where: { userId: user.id, date: { gte: since } }, orderBy: { date: "asc" } }),
      db.hifzPassage.findMany({ where: { userId: user.id }, select: { status: true, needsRevision: true, surahId: true, fromAyah: true, toAyah: true } }),
      db.quizAttempt.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 }),
      db.lessonProgress.findMany({ where: { userId: user.id }, select: { lessonKey: true, completedAt: true } }),
      db.userPreference.findUnique({ where: { userId: user.id } }),
      db.readingProgress.findUnique({ where: { userId: user.id } }),
      db.surahReadingProgress.findMany({ where: { userId: user.id }, orderBy: { lastReadAt: "desc" } }),
      getSurahMeta(),
    ])

    const today = new Date().toISOString().slice(0, 10)
    const todayRow = activity.find((a) => a.date === today)

    // streak: consecutive days (ending today or yesterday) with any activity
    const dates = new Set(activity.filter((a) => a.ayahRead + a.minutesRead + (a.secondsRead || 0) + a.ayahMemorized + a.revisionsDone + a.quizzesTaken + a.tajweedLessons > 0).map((a) => a.date))
    let streak = 0
    const cursor = new Date()
    if (!dates.has(cursor.toISOString().slice(0, 10))) cursor.setDate(cursor.getDate() - 1) // grace: streak survives today-not-yet-done
    while (dates.has(cursor.toISOString().slice(0, 10))) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    }

    const statusDist = { NEW: 0, LEARNING: 0, DEVELOPING: 0, STABLE: 0 }
    for (const p of passages) statusDist[p.status as keyof typeof statusDist] = (statusDist[p.status as keyof typeof statusDist] ?? 0) + 1

    const avgAccuracy = attempts.length ? attempts.reduce((s, a) => s + a.accuracy, 0) / attempts.length : 0
    const totals = activity.reduce(
      (acc, a) => ({
        ayahRead: acc.ayahRead + a.ayahRead,
        ayahMemorized: acc.ayahMemorized + a.ayahMemorized,
        revisions: acc.revisions + a.revisionsDone,
        quizzes: acc.quizzes + a.quizzesTaken,
        minutes: acc.minutes + a.minutesRead,
        seconds: acc.seconds + (a.secondsRead || 0),
      }),
      { ayahRead: 0, ayahMemorized: 0, revisions: 0, quizzes: 0, minutes: 0, seconds: 0 },
    )

    const coveredAyat = passages.reduce((s, p) => s + (p.toAyah - p.fromAyah + 1), 0)
    const metaById = new Map((surahMeta ?? []).map((m) => [m.id, m]))
    const lastSurah = reading ? metaById.get(reading.lastSurahId) : null
    const surahProgressList = surahProgress.map((p) => {
      const meta = metaById.get(p.surahId)
      const seen = parseSeenAyahs(p.seenAyahsJson)
      return {
        surahId: p.surahId,
        surahName: meta?.nameEnglish ?? `Surah ${p.surahId}`,
        surahNameArabic: meta?.nameArabic ?? "",
        ayahCount: meta?.ayahCount ?? 0,
        lastAyah: p.lastAyah,
        seenCount: seen.length,
        secondsSpent: p.secondsSpent,
        completedAt: p.completedAt,
        lastReadAt: p.lastReadAt,
      }
    })

    return ok({
      today: todayRow ?? null,
      activity,
      streak,
      lastRead: reading
        ? {
            surahId: reading.lastSurahId,
            ayah: reading.lastAyah,
            surahName: lastSurah?.nameEnglish ?? `Surah ${reading.lastSurahId}`,
            updatedAt: reading.updatedAt,
          }
        : null,
      surahProgress: surahProgressList,
      statusDist,
      passagesTotal: passages.length,
      coveredAyat,
      needsRevision: passages.filter((p) => p.needsRevision).length,
      avgAccuracy,
      recentAttempts: attempts.slice(0, 8).map((a) => ({ id: a.id, kind: a.kind, accuracy: a.accuracy, total: a.total, correct: a.correct, createdAt: a.createdAt })),
      tajweedCompleted: lessons.length,
      gamificationEnabled: prefs?.gamificationEnabled ?? true,
      totals28: totals,
    })
  } catch (err) {
    return handleError(err)
  }
}

/** Allow users to correct their own records (no shame, no irreversible mistakes). */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = (await req.json()) as { date: string; field: string; value: number }
    const allowed = ["ayahRead", "minutesRead", "ayahMemorized", "revisionsDone", "quizzesTaken", "tajweedLessons"]
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !allowed.includes(body.field) || !Number.isFinite(body.value) || body.value < 0 || body.value > 2000) {
      return handleError(new Error("Invalid correction"))
    }
    const rounded = Math.round(body.value)
    const data: Record<string, number> = { [body.field]: rounded }
    // A manual minutes correction keeps the exact-seconds ledger consistent.
    if (body.field === "minutesRead") data.secondsRead = rounded * 60
    const existing = await db.dailyActivity.findUnique({ where: { userId_date: { userId: user.id, date: body.date } } })
    if (existing) {
      await db.dailyActivity.update({ where: { id: existing.id }, data })
    } else {
      await db.dailyActivity.create({ data: { userId: user.id, date: body.date, ...data } })
    }
    let newlyUnlocked: Awaited<ReturnType<typeof syncReadingRewards>>["newlyUnlocked"] = []
    try {
      newlyUnlocked = (await syncReadingRewards(user.id)).newlyUnlocked
    } catch (err) {
      console.error("[qareen-rewards] reading reward sync failed", err)
    }
    return ok({ corrected: true, newlyUnlocked })
  } catch (err) {
    return handleError(err)
  }
}
