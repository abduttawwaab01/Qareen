import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { handleError, ok } from "@/lib/server-utils"

/**
 * Public directory of approved teachers (safe fields only).
 * Includes engagement-based reliability stats so students can choose confidently.
 */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const q = (url.searchParams.get("q") || "").trim().toLowerCase()
    const teachers = await db.user.findMany({
      where: { role: "TEACHER", teacherStatus: "APPROVED", status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        teacherBio: true,
        teacherCredentials: true,
        createdAt: true,
        isSuperAdmin: true,
        memberTier: true,
        _count: { select: { communityPosts: true, classesTaught: true, assignmentsMade: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    })

    const ids = teachers.map((t) => t.id)
    // Engagement received on teachers' posts (likes + comments)
    const posts = ids.length
      ? await db.communityPost.findMany({ where: { userId: { in: ids } }, select: { userId: true, _count: { select: { likes: true, comments: true } } } })
      : []
    const byTeacher: Record<string, { likes: number; comments: number; posts: number }> = {}
    for (const id of ids) byTeacher[id] = { likes: 0, comments: 0, posts: 0 }
    for (const p of posts) {
      const b = byTeacher[p.userId]; if (!b) continue
      b.posts += 1; b.likes += p._count.likes; b.comments += p._count.comments
    }

    const items = teachers
      .map((t) => {
        const eng = byTeacher[t.id] || { likes: 0, comments: 0, posts: 0 }
        const classes = t._count.classesTaught
        const assignments = t._count.assignmentsMade
        // Transparent reliability score (engagement-based, not a scholarly credential).
        const score = eng.posts * 2 + eng.likes + eng.comments * 2 + classes * 3 + assignments * 2
        const rating = Math.min(5, Math.round((1 + score / 25) * 10) / 10) // 1.0..5.0 display
        return {
          id: t.id,
          name: t.name || "Qareen teacher",
          bio: t.teacherBio || "",
          credentials: t.teacherCredentials || "",
          memberTier: t.memberTier,
          joinedAt: t.createdAt,
          stats: { posts: eng.posts, likesReceived: eng.likes, commentsReceived: eng.comments, classes, assignments },
          reliabilityScore: score,
          rating,
        }
      })
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.bio.toLowerCase().includes(q) || t.credentials.toLowerCase().includes(q))
      .sort((a, b) => b.reliabilityScore - a.reliabilityScore || a.name.localeCompare(b.name))

    return ok({ teachers: items })
  } catch (err) {
    return handleError(err)
  }
}
