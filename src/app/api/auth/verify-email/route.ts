import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { hashToken } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

/** Consume a verification token (dev-fallback flow; SMTP absent in this environment). */
export async function POST(req: NextRequest) {
  try {
    const { token } = await readJson<{ token: string }>(req)
    if (!token) return fail("Verification token is required")
    const rec = await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } })
    if (!rec || rec.purpose !== "verify" || rec.usedAt || rec.expiresAt.getTime() < Date.now()) {
      return fail("This verification link is invalid or has expired", 400)
    }
    await db.$transaction([
      db.user.update({ where: { id: rec.userId }, data: { emailVerifiedAt: new Date() } }),
      db.passwordResetToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
    ])
    return ok({ verified: true })
  } catch (err) {
    return handleError(err)
  }
}
