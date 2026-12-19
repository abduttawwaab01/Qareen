import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireAdmin, requireSuperAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req)
    const url = new URL(req.url)
    const q = (url.searchParams.get("q") || "").trim().toLowerCase()
    const teacherStatus = url.searchParams.get("teacherStatus") || ""
    const users = await db.user.findMany({
      where: {
        status: "ACTIVE",
        ...(teacherStatus ? { teacherStatus } : {}),
        ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] } : {}),
      },
      orderBy: [{ createdAt: "desc" }],
      take: 50,
      select: { id: true, email: true, name: true, role: true, isSuperAdmin: true, teacherStatus: true, memberTier: true, teacherBio: true, teacherCredentials: true, teacherCvUrl: true, teacherCertificateUrl: true, teacherReviewNote: true, createdAt: true },
    })
    return ok({ users })
  } catch (err) { return handleError(err) }
}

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
