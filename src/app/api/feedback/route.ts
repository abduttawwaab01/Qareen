import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { getSessionUser } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp } from "@/lib/server-utils"
import { APP_VERSION } from "@/lib/version"

/**
 * Feedback & improvement channel to the admin.
 * Public (guests may write), rate-limited, stored with optional account link.
 * The admin sees everything in the admin console with a status workflow.
 */

const KINDS = ["idea", "improvement", "bug", "praise", "question", "other"]
const TOPICS = ["reader", "tajweed", "community", "audio", "hifz", "quiz", "classes", "account", "general"]
const STATUSES = ["OPEN", "IN_REVIEW", "PLANNED", "DONE", "DECLINED"]
const MESSAGE_MIN = 8
const MESSAGE_MAX = 2000

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser(req)
    // guests may write too, but they get a tighter bucket
    const bucket = me ? `fb:${me.id}` : `fb-guest:${clientIp(req)}`
    if (!rateLimit(bucket, 5, 10 * 60_000)) {
      return fail("You have sent several messages already — please wait a little before writing again.", 429)
    }

    const body = await req.json().catch(() => ({}) as Record<string, unknown>)
    const kind = KINDS.includes(String(body.kind)) ? String(body.kind) : "idea"
    const topic = TOPICS.includes(String(body.topic)) ? String(body.topic) : "general"
    const message = String(body.message ?? "").trim()
    if (message.length < MESSAGE_MIN) return fail("Please write at least a short sentence so the admin can act on it.")
    if (message.length > MESSAGE_MAX) return fail(`Feedback is limited to ${MESSAGE_MAX} characters.`)

    // contact details are optional and only stored so the admin can reply
    const name = me?.name ?? (typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80) : null)
    const emailRaw = typeof body.email === "string" && body.email.trim() ? body.email.trim().slice(0, 120) : null
    const email = emailRaw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : null
    const page = typeof body.page === "string" ? body.page.slice(0, 120) : null

    const row = await db.feedback.create({
      data: {
        userId: me?.id ?? null,
        name,
        email,
        kind,
        topic,
        message,
        page,
        appVersion: APP_VERSION,
      },
    })
    return ok({
      id: row.id,
      createdAt: row.createdAt,
      signedIn: !!me,
      replyTo: email ?? me?.email ?? null,
    })
  } catch (err) {
    return handleError(err)
  }
}

export async function GET(req: NextRequest) {
  try {
    const me = await getSessionUser(req)
    if (!me) return fail("Sign in to view feedback", 401)
    const url = new URL(req.url)
    const mine = url.searchParams.get("mine") === "1"
    if (!mine && me.role !== "ADMIN") return fail("Administrators only", 403)

    const status = url.searchParams.get("status")
    const where: Record<string, unknown> = mine ? { userId: me.id } : {}
    if (status && STATUSES.includes(status)) where.status = status

    const rows = await db.feedback.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { user: { select: { id: true, name: true, email: true, role: true } } },
    })
    return ok({
      feedback: rows.map((f) => ({
        id: f.id,
        kind: f.kind,
        topic: f.topic,
        message: f.message,
        page: f.page,
        appVersion: f.appVersion,
        status: f.status,
        adminNote: f.adminNote,
        createdAt: f.createdAt,
        name: f.name,
        email: f.email,
        ...(mine ? {} : { user: f.user ?? null }),
      })),
    })
  } catch (err) {
    return handleError(err)
  }
}
