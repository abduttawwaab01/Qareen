import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, readJson, todayKey } from "@/lib/server-utils"

/**
 * Progress sync from the Qareen client (web / APK webview).
 * Mirrors the client's live gamification snapshot (XP, streak, coverage) so
 * teachers, the leaderboard and the admin dashboard see fresh numbers.
 * Client identity: session cookie; today's DailyActivity row is upserted.
 */
export async function POST(req: NextRequest) {
  try {
    const me = await requireUser(req)
    if (!rateLimit(`sync:${me.id}`, 30, 60_000)) return fail("Syncing too often", 429)
    const {
      xp, streak, memorized, memorizedStable, read, minutes, date, tzOffset,
    } = await readJson<{
      xp?: number; streak?: number; memorized?: number; memorizedStable?: number;
      read?: number; minutes?: number; date?: string; tzOffset?: number;
    }>(req)

    const clampInt = (v: unknown, max: number) =>
      (typeof v === "number" && isFinite(v) && v >= 0) ? Math.min(Math.round(v), max) : undefined

    const data: Record<string, unknown> = { lastSyncAt: new Date() }
    const xpVal = clampInt(xp, 10_000_000)
    if (xpVal !== undefined) data.xp = xpVal
    const streakVal = clampInt(streak, 3660)
    if (streakVal !== undefined) data.streak = streakVal
    await db.user.update({ where: { id: me.id }, data })

    const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayKey(tzOffset ?? 0)
    const mem = clampInt(memorized, 6236)
    const memStable = clampInt(memorizedStable, 6236)
    const readVal = clampInt(read, 6236)
    const minutesVal = clampInt(minutes, 1440)
    if (mem !== undefined || readVal !== undefined || minutesVal !== undefined) {
      const existing = await db.dailyActivity.findUnique({ where: { userId_date: { userId: me.id, date: day } } })
      const payload = {
        ayahRead: readVal ?? existing?.ayahRead ?? 0,
        ayahMemorized: mem ?? existing?.ayahMemorized ?? 0,
        minutesRead: minutesVal ?? existing?.minutesRead ?? 0,
        secondsRead: minutesVal !== undefined ? minutesVal * 60 : existing?.secondsRead ?? 0,
      }
      await db.dailyActivity.upsert({
        where: { userId_date: { userId: me.id, date: day } },
        create: { userId: me.id, date: day, ...payload },
        update: payload,
      })
    }

    void memStable
    return ok({ syncedAt: new Date().toISOString() })
  } catch (err) {
    return handleError(err)
  }
}
