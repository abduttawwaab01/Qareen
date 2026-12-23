import { NextRequest } from "next/server"
import type { Prisma } from "@prisma/client"
import { db } from "@/lib/db"
import { requireAdmin, requireSuperAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req)
    const url = new URL(req.url)
    const q = (url.searchParams.get("q") || "").trim().toLowerCase()
    const teacherStatus = url.searchParams.get("teacherStatus") || ""
    const status = url.searchParams.get("status") || ""
    const role = url.searchParams.get("role") || ""
    const page = Number(url.searchParams.get("page") || 0)
    const pageSize = Number(url.searchParams.get("pageSize") || 0)
    const where: Prisma.UserWhereInput = {
      ...(status ? { status } : {}),
      ...(role ? { role } : {}),
      ...(teacherStatus ? { teacherStatus } : {}),
      ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } : {}),
    }
    const select = { id: true, email: true, name: true, role: true, isSuperAdmin: true, status: true, teacherStatus: true, memberTier: true, teacherBio: true, teacherCredentials: true, teacherCvUrl: true, teacherCertificateUrl: true, teacherReviewNote: true, createdAt: true, updatedAt: true }
    if (page > 0 && pageSize > 0) {
      const [total, users] = await Promise.all([
        db.user.count({ where }),
        db.user.findMany({ where, orderBy: [{ createdAt: "desc" }], skip: (page - 1) * pageSize, take: Math.min(pageSize, 100), select }),
      ])
      return ok({ total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)), users })
    }
    const users = await db.user.findMany({ where, orderBy: [{ createdAt: "desc" }], take: 200, select })
    return ok({ users })
  } catch (err) { return handleError(err) }
}

/** Legacy admin actions (approve/reject teacher, set tier/role). */
export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req)
    const body = await readJson<{ action: string; userId: string; memberTier?: string; note?: string; role?: string }>(req)
    const target = await db.user.findUnique({ where: { id: body.userId } })
    if (!target || target.status !== "ACTIVE") return fail("User not found", 404)
    if (target.isSuperAdmin && admin.id !== target.id) return fail("Super admin account cannot be modified", 403)

    if (body.action === "approve_teacher") {
      await db.user.update({ where: { id: target.id }, data: { role: "TEACHER", teacherStatus: "APPROVED", teacherReviewedAt: new Date(), teacherReviewedBy: admin.id, teacherReviewNote: body.note?.slice(0, 500) || null } })
      await db.auditLog.create({ data: { actorId: admin.id, actorEmail: admin.email, action: "teacher.approve", entity: "User", entityId: target.id, metaJson: JSON.stringify({ note: body.note || null }) } })
      return ok({ ok: true })
    }
    if (body.action === "reject_teacher") {
      await db.user.update({ where: { id: target.id }, data: { teacherStatus: "REJECTED", teacherReviewedAt: new Date(), teacherReviewedBy: admin.id, teacherReviewNote: body.note?.slice(0, 500) || null, role: target.role === "TEACHER" ? "LEARNER" : target.role } })
      await db.auditLog.create({ data: { actorId: admin.id, actorEmail: admin.email, action: "teacher.reject", entity: "User", entityId: target.id, metaJson: JSON.stringify({ note: body.note || null }) } })
      return ok({ ok: true })
    }
    if (body.action === "set_member_tier") {
      const memberTier = body.memberTier === "UPGRADED" ? "UPGRADED" : "STANDARD"
      await db.user.update({ where: { id: target.id }, data: { memberTier } })
      await db.auditLog.create({ data: { actorId: admin.id, actorEmail: admin.email, action: "user.member_tier", entity: "User", entityId: target.id, metaJson: JSON.stringify({ memberTier }) } })
      return ok({ ok: true })
    }
    if (body.action === "set_role") {
      await requireAdmin(req)
      const role = String(body.role || "LEARNER").toUpperCase()
      if (!["LEARNER", "HIFZ_STUDENT", "TEACHER", "PARENT", "ADMIN"].includes(role)) return fail("Invalid role")
      if (role === "ADMIN") return fail("Use admin management to grant admin role")
      await db.user.update({ where: { id: target.id }, data: { role, teacherStatus: role === "TEACHER" ? "APPROVED" : target.teacherStatus } })
      await db.auditLog.create({ data: { actorId: admin.id, actorEmail: admin.email, action: "user.role", entity: "User", entityId: target.id, metaJson: JSON.stringify({ role }) } })
      return ok({ ok: true })
    }
    return fail("Unknown action")
  } catch (err) { return handleError(err) }
}

/** Super admin: edit user profile/role/status/tier/teacher state. */
export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireSuperAdmin(req)
    const body = await readJson<{ id: string; name?: string; role?: string; status?: string; memberTier?: string; teacherStatus?: string; teacherReviewNote?: string; isSuperAdmin?: boolean }>(req)
    const target = await db.user.findUnique({ where: { id: String(body.id) } })
    if (!target) return fail("User not found", 404)
    if (target.isSuperAdmin && target.id !== actor.id && body.isSuperAdmin !== false && body.status && body.status !== "ACTIVE") {
      return fail("Cannot deactivate another super admin — use Admins to remove super admin access", 403)
    }
    if (target.isSuperAdmin && target.id !== actor.id && body.isSuperAdmin === false) {
      const remaining = await db.user.count({ where: { isSuperAdmin: true, status: "ACTIVE", id: { not: target.id } } })
      if (remaining < 1) return fail("At least one super admin must remain", 400)
    }
    const data: Record<string, unknown> = {}
    if (typeof body.name === "string") data.name = body.name.trim().slice(0, 120) || null
    if (body.role && ["GUEST", "LEARNER", "HIFZ_STUDENT", "TEACHER", "PARENT", "ADMIN"].includes(body.role)) data.role = body.role
    if (body.status && ["ACTIVE", "SUSPENDED", "DELETED"].includes(body.status)) data.status = body.status
    if (body.memberTier && ["STANDARD", "UPGRADED"].includes(body.memberTier)) data.memberTier = body.memberTier
    if (body.teacherStatus && ["NONE", "PENDING", "APPROVED", "REJECTED", "SUSPENDED"].includes(body.teacherStatus)) data.teacherStatus = body.teacherStatus
    if (typeof body.teacherReviewNote === "string") data.teacherReviewNote = body.teacherReviewNote.trim().slice(0, 1000) || null
    if (typeof body.isSuperAdmin === "boolean" && target.id !== actor.id) data.isSuperAdmin = body.isSuperAdmin
    if (data.role === "ADMIN" || data.isSuperAdmin === true) { data.role = "ADMIN"; data.status = "ACTIVE" }
    if (data.teacherStatus === "APPROVED" && !data.role && target.role === "LEARNER") data.role = "TEACHER"
    if (data.status && data.status !== "ACTIVE") data.sessionVersion = { increment: 1 }
    const user = await db.user.update({ where: { id: target.id }, data, select: { id: true, email: true, name: true, role: true, isSuperAdmin: true, status: true, teacherStatus: true, memberTier: true } })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "user.update", entity: "User", entityId: target.id, metaJson: JSON.stringify({ before: { role: target.role, status: target.status, memberTier: target.memberTier, teacherStatus: target.teacherStatus }, after: data }) } })
    return ok({ user })
  } catch (err) { return handleError(err) }
}

/** Suspend a user (super admin). */
export async function DELETE(req: NextRequest) {
  try {
    const actor = await requireSuperAdmin(req)
    const url = new URL(req.url)
    const id = url.searchParams.get("id")
    if (!id) return fail("Missing id")
    if (id === actor.id) return fail("Cannot delete yourself", 400)
    const target = await db.user.findUnique({ where: { id } })
    if (target?.isSuperAdmin) return fail("Cannot suspend super admin", 403)
    await db.user.update({ where: { id }, data: { status: "SUSPENDED", sessionVersion: { increment: 1 } } })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "user.suspend", entity: "User", entityId: id } })
    return ok({ suspended: true })
  } catch (err) { return handleError(err) }
}
