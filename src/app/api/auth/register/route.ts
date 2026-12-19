import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { hashPassword, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth"
import { fail, handleError, rateLimit, clientIp, readJson } from "@/lib/server-utils"

/**
 * Self-registration creates a LEARNER account. A person may also request a
 * teacher account, but teacher powers are granted only after admin approval.
 * Elevated/admin roles are never accepted from the client.
 */
export async function POST(req: NextRequest) {
  try {
    if (!rateLimit(`register:${clientIp(req)}`, 8, 60_000)) return fail("Too many attempts, please wait a moment", 429)
    const body = await readJson<{
      email: string
      password: string
      name?: string
      accountType?: string
      teacherBio?: string
      teacherCredentials?: string
      teacherCvUrl?: string
      teacherCertificateUrl?: string
    }>(req)
    const email = String(body.email ?? "").toLowerCase().trim()
    const password = String(body.password ?? "")
    const name = String(body.name ?? "").slice(0, 60).trim() || null
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Please enter a valid email address")
    if (!password || password.length < 8) return fail("Password must be at least 8 characters")

    const wantsTeacher = body.accountType === "teacher"
    const teacherBio = String(body.teacherBio ?? "").trim().slice(0, 2000)
    const teacherCredentials = String(body.teacherCredentials ?? "").trim().slice(0, 2000)
    const teacherCvUrl = String(body.teacherCvUrl ?? "").trim().slice(0, 1000)
    const teacherCertificateUrl = String(body.teacherCertificateUrl ?? "").trim().slice(0, 1000)
    if (wantsTeacher) {
      if (teacherCredentials.length < 10) return fail("Teacher credentials are required (minimum 10 characters)")
      if (!teacherCvUrl || !/^https?:\/\//i.test(teacherCvUrl)) return fail("A valid CV/profile link is required for teacher applications")
      if (teacherCertificateUrl && !/^https?:\/\//i.test(teacherCertificateUrl)) return fail("Certificate link must be a valid URL")
    }

    const existing = await db.user.findUnique({ where: { email } })
    if (existing && existing.status === "ACTIVE") return fail("An account with this email already exists", 409)

    const data = {
      email,
      name,
      role: "LEARNER",
      passwordHash: await hashPassword(password),
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      teacherStatus: wantsTeacher ? "PENDING" : "NONE",
      teacherBio: wantsTeacher ? teacherBio || null : null,
      teacherCredentials: wantsTeacher ? teacherCredentials : null,
      teacherCvUrl: wantsTeacher ? teacherCvUrl : null,
      teacherCertificateUrl: wantsTeacher ? teacherCertificateUrl || null : null,
      teacherReviewedAt: null,
      teacherReviewedBy: null,
      teacherReviewNote: null,
    }
    const user = existing ? await db.user.update({ where: { id: existing.id }, data }) : await db.user.create({ data })
    await db.userPreference.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} })
    await db.readingProgress.upsert({ where: { userId: user.id }, create: { userId: user.id, lastSurahId: 1, lastAyah: 1 }, update: {} })
    if (wantsTeacher) {
      await db.auditLog.create({
        data: { actorId: user.id, actorEmail: user.email, action: "teacher.apply", entity: "User", entityId: user.id, metaJson: JSON.stringify({ email, hasCertificate: !!teacherCertificateUrl }) },
      })
    }

    const session = await import("@/lib/auth").then((m) => m.createSession(user.id))
    const res = NextResponse.json({
      ok: true,
      data: {
        user: { id: user.id, email: user.email, name: user.name, role: user.role, locale: user.locale, emailVerified: true, isSuperAdmin: false, teacherStatus: user.teacherStatus, memberTier: user.memberTier },
        emailDelivery: "disabled",
        teacherApplication: wantsTeacher ? "pending" : null,
      },
    })
    res.cookies.set(SESSION_COOKIE, session, sessionCookieOptions())
    return res
  } catch (err) {
    return handleError(err)
  }
}
