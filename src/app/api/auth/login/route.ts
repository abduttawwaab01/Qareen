import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { verifyPassword, createSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp, readJson } from "@/lib/server-utils"
import { prefsToJson } from "@/lib/serialize"

export async function POST(req: NextRequest) {
  try {
    if (!rateLimit(`login:${clientIp(req)}`, 10, 60_000)) return fail("Too many attempts, please wait a moment", 429)
    const { email, password } = await readJson<{ email: string; password: string }>(req)
    if (!email || !password) return fail("Email and password are required")
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } })
    if (!user || user.status !== "ACTIVE" || !(await verifyPassword(password, user.passwordHash))) {
      return fail("Incorrect email or password", 401)
    }
    const session = await createSession(user.id)
    const prefs = await db.userPreference.findUnique({ where: { userId: user.id } })
    const res = NextResponse.json({
      ok: true,
      data: {
        user: { id: user.id, email: user.email, name: user.name, role: user.role, locale: user.locale, emailVerified: !!user.emailVerifiedAt, isSuperAdmin: user.isSuperAdmin, teacherStatus: user.teacherStatus, memberTier: user.memberTier },
        prefs: prefs ? prefsToJson(prefs) : null,
      },
    })
    res.cookies.set(SESSION_COOKIE, session, sessionCookieOptions())
    return res
  } catch (err) {
    return handleError(err)
  }
}
