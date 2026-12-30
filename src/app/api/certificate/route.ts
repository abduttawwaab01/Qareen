import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"
import { listCertificates, syncHifzCertificates } from "@/lib/certificates"
import { syncReadingRewards } from "@/lib/rewards"

/**
 * Hifz certificate wallet: persisted certificates, tier progress and in-app
 * reading rewards for the signed-in learner. Eligible Hifz scopes are synced
 * idempotently so existing stable progress is awarded without any backfill.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const settings = await getSettings()
    const [record, stats, synced, reading] = await Promise.all([
      db.user.findUnique({ where: { id: user.id }, select: { name: true, email: true, createdAt: true } }),
      (async () => {
        const [progress, passages] = await Promise.all([
          db.dailyActivity.findMany({ where: { userId: user.id }, select: { ayahRead: true, ayahMemorized: true, revisionsDone: true } }),
          db.hifzPassage.findMany({ where: { userId: user.id }, select: { status: true } }),
        ])
        return {
          ayatRead: progress.reduce((n, d) => n + d.ayahRead, 0),
          ayatMemorized: passages.length || progress.reduce((n, d) => n + d.ayahMemorized, 0),
          stablePassages: passages.filter((p) => p.status === "STABLE").length,
        }
      })(),
      syncHifzCertificates(user.id, settings),
      syncReadingRewards(user.id),
    ])
    const issued = await listCertificates(user.id)

    return ok({
      certificate: settings.certificate,
      learner: { name: record?.name || user.email.split("@")[0], email: user.email, joinedAt: record?.createdAt },
      stats,
      issued,
      newlyIssued: synced.newlyIssued,
      progress: synced.progress,
      readingRewards: reading.overview,
    })
  } catch (err) {
    return handleError(err)
  }
}
