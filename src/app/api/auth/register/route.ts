import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { hashPassword, randomToken, hashToken, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp, readJson } from "@/lib/server-utils"

/**
 * Email delivery is NOT configured in this environment (no SMTP credentials).
 * Meaningful fallback: a verification token is generated and, when
 * QAREEN_DEV_AUTH_FALLBACK != "0", returned in the response so the UI can offer
 * one-tap verification. In production, wire SMTP and remove the token from the payload.
 */
export async function POST(req: NextRequest) {
  try {
    if (!rateLimit(`register:${clientIp(req)}`, 8, 60_000)) return fail("Too many attempts, please wait a moment", 429)
    const { email, password, name } = await readJson<{ email: string; password: string; name?: string; role?: string }>(req)
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Please enter a valid email address")
    if (!password || password.length < 8) return fail("Password must be at least 8 characters")
    // Roles are never accepted from the client; self-registration always creates
    // a LEARNER. Elevated roles are assigned by an admin.
    const safeRole = "LEARNER"

    const existing = await db.user.findUnique({ where: { email: email.toLowerCase() } })
    if (existing && existing.status === "ACTIVE") return fail("An account with this email already exists", 409)

    const verifyToken = randomToken()
    const data = {
      email: email.toLowerCase(),
      name: name?.slice(0, 60) || null,
      role: safeRole,
      passwordHash: await hashPassword(password),
      status: "ACTIVE",
    }
    const user = existing
      ? await db.user.update({ where: { id: existing.id }, data })
      : await db.user.create({ data })
    await db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(verifyToken), purpose: "verify", expiresAt: new Date(Date.now() + 24 * 3600 * 1000) },
    })
    await db.userPreference.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} })
    await db.readingProgress.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} })

    const session = await import("@/lib/auth").then((m) => m.createSession(user.id))
    // Fail closed: tokens are only exposed when explicitly enabled for local dev.
    const devToken = process.env.QAREEN_DEV_AUTH_FALLBACK === "1" ? verifyToken : undefined
    const res = NextResponse.json({
      ok: true,
      data: {
        user: { id: user.id, email: user.email, name: user.name, role: user.role, locale: user.locale, emailVerified: false },
        verifyToken: devToken,
        emailDelivery: "not-configured",
      },
    })
    res.cookies.set(SESSION_COOKIE, session, sessionCookieOptions())
    return res
  } catch (err) {
    return handleError(err)
  }
}
