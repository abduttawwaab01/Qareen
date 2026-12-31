import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError } from "@/lib/server-utils"
import { readMediaResponse } from "@/lib/media"

/**
 * Stream a post's recitation media. Members-only (auth required), and hidden
 * or expired posts serve 404 to non-admins — files are never publicly static.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    const { id } = await ctx.params
    const post = await db.communityPost.findUnique({
      where: { id },
      select: { status: true, expiresAt: true, media: { orderBy: { createdAt: "asc" }, take: 1 } },
    })
    if (!post || !post.media.length) return fail("No recording found for this post", 404)
    const isAdmin = me.role === "ADMIN" || me.isSuperAdmin
    if (!isAdmin && (post.status !== "VISIBLE" || (post.expiresAt && post.expiresAt.getTime() < Date.now()))) {
      return fail("No recording found for this post", 404)
    }
    const m = post.media[0]
    const res = await readMediaResponse(m.storagePath, m.mimeType, req, "private, max-age=600")
    if (!res) return fail("The recording file is no longer available", 404)
    return res
  } catch (err) {
    return handleError(err)
  }
}
