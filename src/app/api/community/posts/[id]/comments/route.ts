import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, getSessionUser } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp } from "@/lib/server-utils"
import { checkAdab } from "@/lib/adab"

/**
 * Comments & corrections on a post, honoring the author's feedback setting:
 *  - off      → nobody (the thread is read-only)
 *  - members  → any signed-in member
 *  - teachers → TEACHER/ADMIN only (the author may always reply in their own thread)
 * Corrections are marked with kind="correction" so they render distinctly.
 */

const TEACHER_ROLES = ["TEACHER", "ADMIN"]

function canCommentOn(
  post: { allowFeedback: string; userId: string },
  me: { id: string; role: string } | null,
): boolean {
  if (!me) return false
  if (post.userId === me.id) return true // the author may always speak in their own thread
  if (post.allowFeedback === "off") return false
  if (post.allowFeedback === "teachers") return TEACHER_ROLES.includes(me.role)
  return true
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await getSessionUser(req)
    const { id } = await ctx.params
    const post = await db.communityPost.findUnique({ where: { id }, select: { id: true, status: true, userId: true, allowFeedback: true, expiresAt: true } })
    if (!post || post.status !== "VISIBLE" || (post.expiresAt && post.expiresAt.getTime() < Date.now())) {
      return fail("Post not found", 404)
    }
    const comments = await db.postComment.findMany({
      where: { postId: id },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: { user: { select: { id: true, name: true, role: true, isSuperAdmin: true, teacherStatus: true, memberTier: true } } },
    })
    return ok({
      comments: comments.map((c) => ({
        id: c.id,
        body: c.body,
        kind: c.kind,
        createdAt: c.createdAt,
        author: c.user.name || "Anonymous learner",
        authorRole: c.user.role,
        authorIsSuperAdmin: c.user.isSuperAdmin,
        authorTeacherStatus: c.user.teacherStatus,
        authorMemberTier: c.user.memberTier,
        authorId: c.user.id,
        mine: !!me && c.userId === me.id,
      })),
      allowFeedback: post.allowFeedback,
      canComment: canCommentOn(post, me),
      viewerSignedIn: !!me,
    })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    if (!rateLimit(`comment:${clientIp(req)}:${me.id}`, 20, 60_000)) return fail("Commenting too fast — take a breath", 429)
    const { id } = await ctx.params
    const json = await req.json().catch(() => ({}) as Record<string, unknown>)
    const body = String(json.body ?? "").trim()
    const kind = json.kind === "correction" ? "correction" : "comment"
    if (!body) return fail("Write a gentle comment first")
    if (body.length > 500) return fail("Comments are limited to 500 characters")
    const adab = checkAdab(body)
    if (!adab.ok) return fail(adab.error)

    const post = await db.communityPost.findUnique({ where: { id }, select: { id: true, status: true, userId: true, allowFeedback: true, expiresAt: true } })
    if (!post || post.status !== "VISIBLE" || (post.expiresAt && post.expiresAt.getTime() < Date.now())) {
      return fail("Post not found", 404)
    }
    if (!canCommentOn(post, me)) {
      return fail(
        post.allowFeedback === "off"
          ? "The author has closed feedback on this post."
          : "Only teachers may comment on this post.",
        403,
      )
    }
    if (kind === "correction" && !TEACHER_ROLES.includes(me.role)) {
      return fail("Corrections are reserved for teachers.", 403)
    }

    const comment = await db.postComment.create({ data: { postId: id, userId: me.id, body, kind } })
    return ok({ comment })
  } catch (err) {
    return handleError(err)
  }
}
