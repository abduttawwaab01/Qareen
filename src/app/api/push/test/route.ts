// Send a test notification to every device the signed-in user has enabled.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, rateLimit } from "@/lib/server-utils"
import { pushConfigured, sendPush } from "@/lib/push-server"

export const runtime = "nodejs"

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    if (!(await pushConfigured())) return fail("Device notifications are not configured on this server yet.", 503)
    if (!rateLimit(`push-test:${user.id}`, 5, 60_000)) return fail("Too many test notifications — try again in a minute", 429)
    const subs = await db.pushSubscription.findMany({ where: { userId: user.id } })
    if (!subs.length) return fail("No device is enabled for this account yet.", 400)
    const result = await sendPush(subs, {
      title: "Qareen — test notification",
      body: "If you can see this, reminders will reach this device, in sha Allah.",
      url: "/#/notifications",
      tag: "qareen-test",
    })
    if (result.gone.length) {
      await db.pushSubscription.deleteMany({ where: { endpoint: { in: result.gone } } })
    }
    if (result.sent === 0) return fail("The push service did not accept the notification. Try turning this device off and on again.", 502)
    return ok({ sent: result.sent, failed: result.failed, removed: result.gone.length })
  } catch (err) {
    return handleError(err)
  }
}
