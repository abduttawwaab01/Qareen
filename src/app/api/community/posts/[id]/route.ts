import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { removeMediaFile } from "@/lib/media"

/**
 * Single post management.
 *  - DELETE: the author may delete their own post at any time; the admin may
 *    delete any post (moderation, audit-logged).
 *  - PATCH: admin only — hide/unhide (adab moderation), pin/unpin, or extend
 *    the lifetime of a post. Extension is how a "keep this longer" request
 *    from a member is honoured after they contact the admin.
 */

const MAX_EXTEND_HOURS = 24 * 365

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireUser(req, "ADMIN")
    const { id } = await ctx.params
    const { action, hours } = await readJson<{ action?: string; hours?: number }>(req)
    const post = await db.communityPost.findUnique({ where: { id } })
    if (!post) return fail("Post not found", 404)

    const data: { status?: string; pinned?: boolean; expiresAt?: Date | null } = {}
    switch (action) {
      case "hide":
        data.status = "HIDDEN"
        break
      case "unhide":
        data.status = "VISIBLE"
        break
      case "pin":
        data.pinned = true
        break
      case "unpin":
        data.pinned = false
        break
      case "extend": {
        if (typeof hours !== "number" || !Number.isFinite(hours) || Math.round(hours) <= 0) {
          return fail("Provide the number of hours to extend (1 — 8760), or use permanent.")
        }
        const h = Math.round(hours)
        if (!admin.isSuperAdmin && h > MAX_EXTEND_HOURS) return fail(`Extensions are capped at ${MAX_EXTEND_HOURS} hours; pin permanently instead.`)
        data.expiresAt = new Date(Date.now() + h * 3600_000)
        break
      }
      case "permanent":
        data.expiresAt = null
        data.pinned = true
        break
      default:
        return fail("Unknown moderation action")
    }

    const updated = await db.communityPost.update({ where: { id }, data })
    await db.auditLog.create({
      data: {
        actorId: admin.id, actorEmail: admin.email, action: `post.${action}`,
        entity: "CommunityPost", entityId: id,
        metaJson: JSON.stringify({ ...data, expiresAt: data.expiresAt instanceof Date ? data.expiresAt.toISOString() : data.expiresAt ?? null }),
      },
    })
    return ok({ post: { id: updated.id, pinned: updated.pinned, status: updated.status, expiresAt: updated.expiresAt } })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    const { id } = await ctx.params
    const post = await db.communityPost.findUnique({ where: { id }, include: { media: { select: { storagePath: true } } } })
    if (!post) return fail("Post not found", 404)
    if (post.userId !== me.id && me.role !== "ADMIN") return fail("You can only delete your own posts", 403)
    await db.communityPost.delete({ where: { id } }) // media rows cascade; files need manual unlink
    for (const m of post.media) await removeMediaFile(m.storagePath)
    if (me.role === "ADMIN" && post.userId !== me.id) {
      await db.auditLog.create({
        data: {
          actorId: me.id, actorEmail: me.email, action: "post.delete",
          entity: "CommunityPost", entityId: id, metaJson: JSON.stringify({ authorId: post.userId }),
        },
      })
    }
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
