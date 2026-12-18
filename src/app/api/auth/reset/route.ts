import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { hashToken, hashPassword, createSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function POST(req: NextRequest) {
  try {
    const { token, password } = await readJson<{ token: string; password: string }>(req)
    if (!token || !password) return fail("Token and new password are required")
    if (password.length < 8) return fail("Password must be at least 8 characters")
    const rec = await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } })
    if (!rec || rec.purpose !== "reset" || rec.usedAt || rec.expiresAt.getTime() < Date.now()) {
      return fail("This reset link is invalid or has expired", 400)
    }
    const passwordHash = await hashPassword(password)
    await db.$transaction([
      db.user.update({
        where: { id: rec.userId },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      }),
      db.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
    ])
    const session = await createSession(rec.userId)
    const user = await db.user.findUnique({ where: { id: rec.userId } })
    const res = ok({
      user: { id: user!.id, email: user!.email, name: user!.name, role: user!.role, locale: user!.locale, emailVerified: !!user!.emailVerifiedAt },
    })
    res.cookies.set(SESSION_COOKIE, session, sessionCookieOptions())
    return res as unknown as NextResponse
  } catch (err) {
    return handleError(err)
  }
}
