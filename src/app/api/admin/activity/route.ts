import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

/**
 * Admin/super-admin activity overview — interactions across the app.
 * Read-only view; includes posts, comments, likes, feedback, members, quiz
 * attempts, lessons, classes, Hifz focus and audit log (most recent first).
 */
export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req)
    const url = new URL(req.url)
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get("limit")) || 80))
    const [posts, comments, likes, feedback, users, quizzes, lessons, classes, focus, audit] = await Promise.all([
      db.communityPost.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, body: true, kind: true, status: true, createdAt: true, expiresAt: true, user: { select: { id: true, name: true, email: true, role: true, isSuperAdmin: true } }, _count: { select: { comments: true, likes: true } } } }),
      db.postComment.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, body: true, kind: true, createdAt: true, user: { select: { id: true, name: true, email: true } }, post: { select: { id: true, body: true } } } }),
      db.postLike.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, createdAt: true, user: { select: { id: true, name: true, email: true } }, post: { select: { id: true, body: true } } } }),
      db.feedback.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, kind: true, topic: true, message: true, status: true, createdAt: true, name: true, email: true, user: { select: { id: true, name: true, email: true } } } }),
      db.user.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, name: true, email: true, role: true, isSuperAdmin: true, status: true, teacherStatus: true, memberTier: true, createdAt: true } }),
      db.quizAttempt.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, correct: true, total: true, accuracy: true, kind: true, scope: true, createdAt: true, user: { select: { id: true, name: true, email: true } } } }),
      db.lessonProgress.findMany({ orderBy: { completedAt: "desc" }, take: limit, select: { id: true, lessonKey: true, score: true, completedAt: true, user: { select: { id: true, name: true, email: true } } } }),
      db.liveClass.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, title: true, hostName: true, status: true, startsAt: true, createdAt: true } }),
      db.hifzFocusLock.findMany({ orderBy: { updatedAt: "desc" }, take: limit, select: { id: true, userId: true, sessionId: true, currentIndex: true, startedAt: true, updatedAt: true, clearReason: true } }),
      db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: limit, select: { id: true, action: true, entity: true, entityId: true, actorEmail: true, metaJson: true, createdAt: true } }),
    ])
    return ok({
      counts: { posts: posts.length, comments: comments.length, likes: likes.length, feedback: feedback.length, users: users.length, quizzes: quizzes.length, lessons: lessons.length, classes: classes.length, focus: focus.length, audit: audit.length },
      posts, comments, likes, feedback, users, quizzes, lessons, classes, focus, audit,
    })
  } catch (err) {
    return handleError(err)
  }
}
