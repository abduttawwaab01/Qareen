// Compatibility layer around Auth.js v5.
// Keeps the existing `getSessionUser(req)` / `requireUser(req, minRole)` and
// `/api/auth/*` contracts so the ~50 route handlers and the zustand store do
// not need to change. Sessions are Auth.js JWT cookies; password reset and
// email verification tokens remain DB-backed HMAC hashes.
import { NextRequest } from "next/server"
import { encode } from "next-auth/jwt"
import { hmac } from "@noble/hashes/hmac.js"
import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"
import { auth } from "../../auth"
import { db } from "@/lib/db"
import { SESSION_COOKIE, SESSION_TTL_DAYS, USE_SECURE_COOKIES } from "@/lib/auth-constants"
import { hashPassword, verifyPassword } from "@/lib/password"

export { SESSION_COOKIE, SESSION_TTL_DAYS }
export { hashPassword, verifyPassword }

const SECRET = process.env.AUTH_SECRET || ""
const encoder = new TextEncoder()

export function hashToken(token: string): string {
  return bytesToHex(hmac(sha256, encoder.encode(SECRET), encoder.encode(token)))
}

export function randomToken(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
}

/** Issues an Auth.js-compatible encrypted session token for custom endpoints. */
export async function createSession(userId: string): Promise<string> {
  if (!SECRET) throw new Error("AUTH_SECRET is not configured")
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user || user.status !== "ACTIVE") throw new AuthError("Account unavailable", 401)
  return encode({
    token: {
      sub: user.id,
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      locale: user.locale,
      verified: !!user.emailVerifiedAt,
      sv: user.sessionVersion,
      sa: user.isSuperAdmin,
    },
    secret: SECRET,
    salt: SESSION_COOKIE,
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  })
}

/** JWT sessions are stateless; clearing the cookie is sufficient to sign out. */
export async function destroySession(_token: string): Promise<void> {
  return
}

export type SafeUser = {
  id: string
  email: string
  name: string | null
  role: string
  locale: string
  emailVerified: boolean
  isSuperAdmin: boolean
  teacherStatus: string
  memberTier: string
}

export async function getSessionUser(_req: NextRequest): Promise<SafeUser | null> {
  const session = await auth()
  if (!session?.user?.id) return null
  // Re-read the user so role changes, deactivation and deletion take effect
  // immediately instead of waiting for the JWT to expire.
  const record = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      status: true,
      role: true,
      locale: true,
      emailVerifiedAt: true,
      email: true,
      name: true,
      sessionVersion: true,
      isSuperAdmin: true,
      teacherStatus: true,
      memberTier: true,
    },
  })
  if (!record || record.status !== "ACTIVE") return null
  if (record.sessionVersion !== (session.user.sessionVersion ?? 0)) return null
  return {
    id: session.user.id,
    email: record.email,
    name: record.name,
    role: record.role,
    locale: record.locale,
    emailVerified: !!record.emailVerifiedAt,
    isSuperAdmin: record.isSuperAdmin,
    teacherStatus: record.teacherStatus ?? "NONE",
    memberTier: record.memberTier ?? "STANDARD",
  }
}

export function sessionCookieOptions(maxAgeDays = SESSION_TTL_DAYS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: USE_SECURE_COOKIES,
    path: "/",
    maxAge: maxAgeDays * 24 * 3600,
  }
}

export class AuthError extends Error {
  status: number
  constructor(message: string, status = 401) {
    super(message)
    this.status = status
  }
}

/** RBAC guard. ADMIN is allowed everywhere. */
const ROLE_RANK: Record<string, number> = {
  GUEST: 0,
  LEARNER: 1,
  HIFZ_STUDENT: 2,
  PARENT: 3,
  TEACHER: 4,
  ADMIN: 9,
}

export async function requireSuperAdmin(req: NextRequest): Promise<SafeUser> {
  const user = await requireUser(req, "ADMIN")
  if (!user.isSuperAdmin) throw new AuthError("Super admin access required", 403)
  return user
}

export async function requireAdmin(req: NextRequest): Promise<SafeUser> {
  return requireUser(req, "ADMIN")
}

export async function requireApprovedTeacher(req: NextRequest): Promise<SafeUser> {
  const user = await getSessionUser(req)
  if (!user) throw new AuthError("Sign in required", 401)
  if (user.role === "ADMIN" || user.isSuperAdmin) return user
  if (user.role !== "TEACHER" || user.teacherStatus !== "APPROVED") {
    throw new AuthError("Approved teacher access required", 403)
  }
  return user
}

export async function requireUser(req: NextRequest, minRole?: string): Promise<SafeUser> {
  const user = await getSessionUser(req)
  if (!user) throw new AuthError("Sign in required", 401)
  const effectiveAdmin = user.role === "ADMIN" || user.isSuperAdmin
  if (minRole) {
    const rank = ROLE_RANK[user.role] ?? 0
    const min = ROLE_RANK[minRole] ?? 0
    // Explicit allow: admins and super admins always pass; otherwise rank must
    // meet the minimum and TEACHER/PARENT are not interchangeable.
    if (!effectiveAdmin && rank < min) throw new AuthError("Not permitted for your role", 403)
    // Prevent cross-access where same/lower rank was previously ambiguous.
    if (!effectiveAdmin && minRole === "TEACHER" && user.role !== "TEACHER") throw new AuthError("Teacher access required", 403)
    if (!effectiveAdmin && minRole === "PARENT" && user.role !== "PARENT") throw new AuthError("Parent access required", 403)
  }
  return user
}
