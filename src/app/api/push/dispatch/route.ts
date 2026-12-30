// Reminder dispatch — hit on a schedule by the external pinger (every 5 min)
// with either `?key=<CRON_SECRET>` or `Authorization: Bearer <CRON_SECRET>`.
// Finds enabled reminders currently due (timezone-aware, day-of-week aware,
// quiet-hour deferral, 30-minute grace window), sends Web Push to the user's
// registered devices, prunes dead subscriptions, and records lastSentAt so an
// occurrence is delivered once.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { fail, handleError, ok } from "@/lib/server-utils"
import { alreadySentForDue, copyFor, parseDays, reminderDue, safeTimezone } from "@/lib/reminder-schedule"
import { getCronSecret, pushConfigured, sendPush } from "@/lib/push-server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

async function isAuthorized(req: NextRequest): Promise<boolean> {
  const secret = await getCronSecret()
  if (!secret) return false
  const auth = req.headers.get("authorization") ?? ""
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : ""
  const key = req.nextUrl.searchParams.get("key") ?? ""
  return bearer === secret || key === secret
}

async function run(req: NextRequest) {
  if (!(await getCronSecret())) return fail("Reminder scheduling is not configured (missing CRON_SECRET)", 503)
  if (!(await isAuthorized(req))) return fail("Unauthorized", 401)
  if (!(await pushConfigured())) return fail("Device notifications are not configured on this server yet.", 503)

  const now = new Date()
  const reminders = await db.reminderSetting.findMany({
    where: { enabled: true },
    include: { user: { select: { pushSubscriptions: true } } },
  })

  let checked = 0
  let due = 0
  let notified = 0
  let sent = 0
  let failed = 0
  const gone: string[] = []

  for (const r of reminders) {
    checked += 1
    const timezone = safeTimezone(r.timezone)
    const spec = {
      timeOfDay: r.timeOfDay,
      days: parseDays(r.days),
      quietStart: r.quietStart,
      quietEnd: r.quietEnd,
      timezone,
    }
    const info = reminderDue(spec, now)
    if (!info.due) continue
    due += 1
    // One delivery per reminder occurrence (tracked by the local day the
    // reminder was set for, so a 23:50 reminder delivered at 00:10 does not
    // suppress the next evening's reminder).
    if (alreadySentForDue(r.lastSentAt, spec, now)) continue
    const subs = r.user.pushSubscriptions
    if (!subs.length) continue // no registered device; leave unacknowledged for the in-app scheduler

    const copy = copyFor(r.kind)
    const occurrenceKey = info.occurrenceKey
    const result = await sendPush(subs, {
      ...copy,
      kind: r.kind,
      occurrenceKey,
      tag: `qareen-${r.kind}-${occurrenceKey}`,
    })
    sent += result.sent
    failed += result.failed
    gone.push(...result.gone)
    if (result.sent > 0) {
      await db.reminderSetting.update({ where: { id: r.id }, data: { lastSentAt: now } })
      notified += 1
    }
  }

  if (gone.length) {
    await db.pushSubscription.deleteMany({ where: { endpoint: { in: Array.from(new Set(gone)) } } })
  }

  return ok({ checked, due, notified, sent, failed, removed: gone.length, at: now.toISOString() })
}

export async function GET(req: NextRequest) {
  try {
    return await run(req)
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    return await run(req)
  } catch (err) {
    return handleError(err)
  }
}
