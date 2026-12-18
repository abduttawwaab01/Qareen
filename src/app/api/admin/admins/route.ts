import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { hashPassword, requireSuperAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

/** Super-admin only: list/create/remove admins. No public registration path. */
export async function GET(req: NextRequest) {
  try {
    await requireSuperAdmin(req)
    const admins = await db.user.findMany({
      where: { OR: [{ role: "ADMIN" }, { isSuperAdmin: true }] },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, name: true, role: true, isSuperAdmin: true, status: true, createdAt: true },
    })
    return ok({ admins })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSuperAdmin(req)
    const body = await readJson<{ email?: string; password?: string; name?: string; superAdmin?: boolean }>(req)
    const email = String(body.email ?? "").trim().toLowerCase()
    const password = String(body.password ?? "")
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email")
    if (password.length < 8) return fail("Password must be at least 8 characters")
    if (await db.user.findUnique({ where: { email } })) return fail("An account with that email already exists", 409)

    const admin = await db.user.create({
      data: {
        email,
        name: String(body.name ?? "").trim() || null,
        role: "ADMIN",
        isSuperAdmin: !!body.superAdmin,
        passwordHash: await hashPassword(password),
        emailVerifiedAt: new Date(),
      },
    })
    await db.auditLog.create({
      data: { actorId: actor.id, actorEmail: actor.email, action: "admin.create", entity: "User", entityId: admin.id, metaJson: JSON.stringify({ email, superAdmin: !!body.superAdmin }) },
    })
    return ok({ admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role, isSuperAdmin: admin.isSuperAdmin } })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await requireSuperAdmin(req)
    const url = new URL(req.url)
    const id = url.searchParams.get("id") ?? ""
    if (!id) return fail("Missing admin id")
    if (id === actor.id) return fail("You cannot remove yourself")
    const target = await db.user.findUnique({ where: { id } })
    if (!target) return fail("Admin not found", 404)
    if (!target.isSuperAdmin && target.role !== "ADMIN") return fail("That account is not an admin", 400)
    if (target.isSuperAdmin) {
      const count = await db.user.count({ where: { isSuperAdmin: true, status: "ACTIVE" } })
      if (count <= 1) return fail("At least one super admin must remain")
    }
    await db.user.update({
      where: { id },
      data: { role: "LEARNER", isSuperAdmin: false, sessionVersion: { increment: 1 } },
    })
    await db.auditLog.create({
      data: { actorId: actor.id, actorEmail: actor.email, action: "admin.remove", entity: "User", entityId: id, metaJson: JSON.stringify({ email: target.email }) },
    })
    return ok({ removed: true })
  } catch (err) {
    return handleError(err)
  }
}
