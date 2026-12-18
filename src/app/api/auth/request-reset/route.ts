import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { randomToken, hashToken } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp, readJson } from "@/lib/server-utils"

/**
 * Password recovery. SMTP is not configured here: the reset token is returned to
 * the requesting client when QAREEN_DEV_AUTH_FALLBACK != "0" (documented fallback).
 * In production, email the token instead and remove it from the response.
 */
export async function POST(req: NextRequest) {
  try {
    if (!rateLimit(`reset:${clientIp(req)}`, 5, 60_000)) return fail("Too many attempts, please wait a moment", 429)
    const { email } = await readJson<{ email: string }>(req)
    if (!email) return fail("Email is required")
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } })
    if (!user || user.status !== "ACTIVE") {
      // Do not reveal account existence
      return ok({ sent: true, emailDelivery: "not-configured" })
    }
    const token = randomToken()
    await db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), purpose: "reset", expiresAt: new Date(Date.now() + 3600 * 1000) },
    })
    // Fail closed: tokens are only exposed when explicitly enabled for local dev.
    const devToken = process.env.QAREEN_DEV_AUTH_FALLBACK === "1" ? token : undefined
    return ok({ sent: true, emailDelivery: "not-configured", resetToken: devToken })
  } catch (err) {
    return handleError(err)
  }
}
