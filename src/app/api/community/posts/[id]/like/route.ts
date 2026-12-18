import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"

/** Toggle a like on a community post. (Post deletion & moderation live at /api/community/posts/[id].) */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    const { id } = await ctx.params
    const post = await db.communityPost.findUnique({ where: { id } })
    if (!post) return fail("Post not found", 404)

    const existing = await db.postLike.findUnique({
      where: { postId_userId: { postId: id, userId: me.id } },
    })
    if (existing) {
      await db.postLike.delete({ where: { id: existing.id } })
      const count = await db.postLike.count({ where: { postId: id } })
      return ok({ liked: false, likes: count })
    }
    await db.postLike.create({ data: { postId: id, userId: me.id } })
    const count = await db.postLike.count({ where: { postId: id } })
    return ok({ liked: true, likes: count })
  } catch (err) {
    return handleError(err)
  }
}
