import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson, bumpDailyActivity } from "@/lib/server-utils"
import { syncReadingRewards } from "@/lib/rewards"

/** Last-read position (per user). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { surahId, ayahNumber } = await readJson<{ surahId: number; ayahNumber: number }>(req)
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114 || !Number.isInteger(ayahNumber) || ayahNumber < 1) {
      return fail("Invalid position")
    }
    await db.readingProgress.upsert({
      where: { userId: user.id },
      create: { userId: user.id, lastSurahId: surahId, lastAyah: ayahNumber },
      update: { lastSurahId: surahId, lastAyah: ayahNumber },
    })
    return ok({ saved: true })
  } catch (err) {
    return handleError(err)
  }
}

/** Reading activity ledger (ayat read + minutes). */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { ayahRead = 0, minutesRead = 0 } = await readJson<{ ayahRead?: number; minutesRead?: number }>(req)
    if (ayahRead > 0) await bumpDailyActivity(user.id, "ayahRead", Math.min(ayahRead, 500))
    if (minutesRead > 0) await bumpDailyActivity(user.id, "minutesRead", Math.min(minutesRead, 240))
    // Reading milestones are celebrated in-app only; they never issue certificates.
    let newlyUnlocked: Awaited<ReturnType<typeof syncReadingRewards>>["newlyUnlocked"] = []
    try {
      newlyUnlocked = (await syncReadingRewards(user.id)).newlyUnlocked
    } catch (err) {
      console.error("[qareen-rewards] reading reward sync failed", err)
    }
    return ok({ saved: true, newlyUnlocked })
  } catch (err) {
    return handleError(err)
  }
}
