import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"

/** Certificate data for the signed-in learner, using super-admin certificate branding. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const settings = await getSettings()
    const [record, progress, passages] = await Promise.all([
      db.user.findUnique({ where: { id: user.id }, select: { name: true, email: true, createdAt: true } }),
      db.dailyActivity.findMany({ where: { userId: user.id }, select: { ayahRead: true, ayahMemorized: true, revisionsDone: true } }),
      db.hifzPassage.findMany({ where: { userId: user.id }, select: { status: true } }),
    ])
    const ayatRead = progress.reduce((n, d) => n + d.ayahRead, 0)
    const ayatMemorized = passages.length || progress.reduce((n, d) => n + d.ayahMemorized, 0)
    return ok({
      certificate: settings.certificate,
      learner: { name: record?.name || user.email.split('@')[0], email: user.email, joinedAt: record?.createdAt },
      stats: { ayatRead, ayatMemorized, stablePassages: passages.filter((p) => p.status === 'STABLE').length },
    })
  } catch (err) {
    return handleError(err)
  }
}
