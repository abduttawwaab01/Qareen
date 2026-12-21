import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { hashPassword, requireSuperAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

/** Super-admin only: create an account of ANY role for ANY user from the portal. */
export async function POST(req: NextRequest) {
  try {
    const actor = await requireSuperAdmin(req)
    const body = await readJson<{ email?: string; password?: string; name?: string; role?: string; isSuperAdmin?: boolean; teacherStatus?: string; memberTier?: string }>(req)
    const email = String(body.email ?? "").trim().toLowerCase()
    const password = String(body.password ?? "")
    const allowedRoles = ["LEARNER", "HIFZ_STUDENT", "TEACHER", "PARENT", "ADMIN"]
    const role = allowedRoles.includes(String(body.role ?? "").toUpperCase()) ? String(body.role).toUpperCase() : "LEARNER"
    const isSuperAdmin = !!body.isSuperAdmin
    if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email")
    if (password.length < 8) return fail("Password must be at least 8 characters")
    if (await db.user.findUnique({ where: { email } })) return fail("An account with that email already exists", 409)

    const user = await db.user.create({
      data: {
        email,
        name: String(body.name ?? "").trim() || null,
        role,
        isSuperAdmin,
        passwordHash: await hashPassword(password),
        emailVerifiedAt: new Date(), // no email verification flow
        teacherStatus: role === "TEACHER" ? "APPROVED" : (["NONE", "PENDING", "APPROVED", "REJECTED", "SUSPENDED"].includes(String(body.teacherStatus)) ? String(body.teacherStatus) : "NONE"),
        memberTier: body.memberTier === "UPGRADED" ? "UPGRADED" : "STANDARD",
      },
    })
    await db.auditLog.create({
      data: {
        actorId: actor.id, actorEmail: actor.email,
        action: "user.create", entity: "User", entityId: user.id,
        metaJson: JSON.stringify({ email, role, isSuperAdmin, createdBySuperAdmin: true }),
      },
    })
    return ok({ user: { id: user.id, email: user.email, name: user.name, role: user.role, isSuperAdmin: user.isSuperAdmin }, credentials: { email, password } })
  } catch (err) {
    return handleError(err)
  }
}
