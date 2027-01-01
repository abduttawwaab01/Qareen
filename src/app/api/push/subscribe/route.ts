// Device push registration — the Reminders page calls this when the learner
// enables device notifications, and the service worker calls it on
// pushsubscriptionchange. The device that registers defines the reminder
// time zone, so the times set on it mean what its clock shows.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { safeTimezone } from "@/lib/reminder-schedule"

type SubscribeBody = { endpoint?: string; p256dh?: string; auth?: string; timezone?: string }

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<SubscribeBody>(req)
    if (!body.endpoint || !body.p256dh || !body.auth) return fail("Incomplete push subscription")
    const timezone = safeTimezone(body.timezone)
    const userAgent = req.headers.get("user-agent") ?? undefined
    const subscription = await db.pushSubscription.upsert({
      where: { endpoint: body.endpoint },
      create: { userId: user.id, endpoint: body.endpoint, p256dh: body.p256dh, auth: body.auth, timezone, userAgent },
      update: { userId: user.id, p256dh: body.p256dh, auth: body.auth, timezone, userAgent, lastSeenAt: new Date() },
    })
    // The device that asks to be nudged defines what its reminder times mean:
    // sync the user's reminders to this device's time zone.
    await db.reminderSetting.updateMany({ where: { userId: user.id }, data: { timezone } })
    return ok({ id: subscription.id, timezone: subscription.timezone })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{ endpoint?: string }>(req)
    if (!body.endpoint) return fail("Missing endpoint")
    await db.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: user.id } })
    return ok({ removed: true })
  } catch (err) {
    return handleError(err)
  }
}
