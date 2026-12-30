// In-app reminder acknowledgement — when an open tab/PWA shows a due reminder
// locally, it records lastSentAt so the server push scheduler does not deliver
// the same occurrence a second time.
import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { REMINDER_KINDS } from "@/lib/reminder-schedule"

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{ kind?: string }>(req)
    if (!body.kind || !(REMINDER_KINDS as readonly string[]).includes(body.kind)) return fail("Unknown reminder kind")
    const reminder = await db.reminderSetting.findUnique({
      where: { userId_kind: { userId: user.id, kind: body.kind } },
      select: { id: true },
    })
    if (!reminder) return ok({ acked: false })
    await db.reminderSetting.update({ where: { id: reminder.id }, data: { lastSentAt: new Date() } })
    return ok({ acked: true })
  } catch (err) {
    return handleError(err)
  }
}
