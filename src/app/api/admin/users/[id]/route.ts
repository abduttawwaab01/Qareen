import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireAdmin, requireSuperAdmin, requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { removeMediaFile } from "@/lib/media"

const ROLES = ["GUEST", "LEARNER", "HIFZ_STUDENT", "TEACHER", "PARENT", "ADMIN"]

/** Admin: change a user's role and/or account status (suspend/reactivate). */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireUser(req, "ADMIN")
    const { id } = await ctx.params
    const { role, status } = await readJson<{ role?: string; status?: string }>(req)

    if (role !== undefined && !ROLES.includes(role)) return fail("Unknown role")
    if (status !== undefined && !["ACTIVE", "DELETED"].includes(status)) return fail("Unknown status")
    if (id === admin.id && (role !== "ADMIN" || status !== undefined)) {
      return fail("Admins cannot demote or suspend their own account", 400)
    }

    const target = await db.user.findUnique({ where: { id } })
    if (!target) return fail("User not found", 404)
    if ((role === "ADMIN" && target.role !== "ADMIN") || target.isSuperAdmin) await requireAdmin(req)

    const data: Record<string, unknown> = {}
    if (role !== undefined) data.role = role
    if (status !== undefined) data.status = status
    const updated = await db.user.update({ where: { id }, data })

    /* suspending an account revokes JWT sessions immediately */
    if (status === "DELETED") {
      await db.user.update({ where: { id }, data: { sessionVersion: { increment: 1 } } })
    }

    await db.auditLog.create({
      data: {
        actorId: admin.id, actorEmail: admin.email, action: "user.update",
        entity: "User", entityId: id, metaJson: JSON.stringify(data),
      },
    })

    return ok({ user: { id: updated.id, email: updated.email, name: updated.name, role: updated.role, status: updated.status } })
  } catch (err) {
    return handleError(err)
  }
}

/** Super admin: permanently erase an account and all of its data (cascade). */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireSuperAdmin(req)
    const { id } = await ctx.params
    if (id === admin.id) return fail("You cannot delete your own account here — use privacy → delete account", 400)
    const target = await db.user.findUnique({ where: { id } })
    if (!target) return fail("User not found", 404)
    if (target.isSuperAdmin) return fail("Cannot delete a super admin account. Remove super-admin access first.", 403)

    // collect recitation files BEFORE the cascade so no orphan files remain on disk
    const mediaFiles = await db.postMedia.findMany({
      where: { post: { userId: id } },
      select: { storagePath: true },
    })

    await db.user.delete({ where: { id } })   // relations cascade (posts, media rows, comments…)
    for (const m of mediaFiles) await removeMediaFile(m.storagePath)
    await db.auditLog.create({
      data: {
        actorId: admin.id, actorEmail: admin.email, action: "user.delete",
        entity: "User", entityId: id, metaJson: JSON.stringify({ email: target.email }),
      },
    })
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
