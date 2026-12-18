import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"

/** Delete a comment: its author, the post's author, or an admin (audit-logged). */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string; commentId: string }> }) {
  try {
    const me = await requireUser(req)
    const { id, commentId } = await ctx.params
    const comment = await db.postComment.findUnique({ where: { id: commentId } })
    if (!comment || comment.postId !== id) return fail("Comment not found", 404)
    const post = await db.communityPost.findUnique({ where: { id }, select: { userId: true } })
    if (!post) return fail("Post not found", 404)
    const allowed = comment.userId === me.id || post.userId === me.id || me.role === "ADMIN"
    if (!allowed) return fail("You can only delete your own comments", 403)
    await db.postComment.delete({ where: { id: commentId } })
    if (me.role === "ADMIN" && comment.userId !== me.id) {
      await db.auditLog.create({
        data: {
          actorId: me.id, actorEmail: me.email, action: "comment.delete",
          entity: "PostComment", entityId: commentId, metaJson: JSON.stringify({ postId: id, authorId: comment.userId }),
        },
      })
    }
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
