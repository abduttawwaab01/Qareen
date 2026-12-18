import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const dayAgo = new Date(Date.now() - 86_400_000)
    const [users, surahs, ayat, texts, reciters, lessons, plans, passages, attempts, importJobs, auditCount, posts, postLikes, hiddenPosts, activeToday, mediaCount] =
      await Promise.all([
        db.user.count(),
        db.surah.count(),
        db.ayah.count(),
        db.ayahText.count(),
        db.reciter.count({ where: { isActive: true } }),
        db.tajweedLesson.count(),
        db.hifzPlan.count(),
        db.hifzPassage.count(),
        db.quizAttempt.count(),
        db.importJob.findMany({ orderBy: { startedAt: "desc" }, take: 10 }),
        db.auditLog.count(),
        db.communityPost.count(),
        db.postLike.count(),
        db.communityPost.count({ where: { status: "HIDDEN" } }),
        db.user.count({ where: { lastSyncAt: { gte: dayAgo } } }),
        db.postMedia.count(),
      ])
    const byRole = await db.user.groupBy({ by: ["role"], _count: true })
    return ok({
      content: { surahs, ayat, texts, reciters, lessons, corpusIntegrity: surahs === 114 && ayat === 6236 },
      users: { total: users, activeToday, byRole: byRole.map((r) => ({ role: r.role, count: r._count })) },
      learning: { plans, passages, attempts },
      community: { posts, likes: postLikes, hidden: hiddenPosts, media: mediaCount },
      importJobs: importJobs.map((j) => ({ id: j.id, kind: j.kind, source: j.source, status: j.status, startedAt: j.startedAt, report: JSON.parse(j.reportJson) })),
      auditEntries: auditCount,
    })
  } catch (err) {
    return handleError(err)
  }
}
