import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok, readJson } from "@/lib/server-utils"
import { safeTimezone } from "@/lib/reminder-schedule"

const DEFAULT_REMINDER_KINDS = ["reading", "memorization"] as const
const DEFAULT_REMINDER_TIME = "08:00"
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 0]

/**
 * Turn on the daily Qur'an routine for a member in one call:
 *   - reading at 08:00 (their local time zone),
 *   - Hifz / memorization practice at 08:00,
 * both every day. Existing reminder times are preserved when a row already
 * exists; only missing rows are created with the 8:00 AM default.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    let timezone = "UTC"
    try {
      const body = await readJson<{ timezone?: string }>(req)
      timezone = safeTimezone(body?.timezone)
    } catch {
      timezone = safeTimezone(undefined)
    }

    const existing = await db.reminderSetting.findMany({
      where: { userId: user.id, kind: { in: [...DEFAULT_REMINDER_KINDS] } },
    })
    const byKind = new Map(existing.map((r) => [r.kind, r]))
    await db.$transaction(
      DEFAULT_REMINDER_KINDS.map((kind) => {
        const row = byKind.get(kind)
        if (row) {
          return db.reminderSetting.update({
            where: { id: row.id },
            data: { enabled: true, timezone },
          })
        }
        return db.reminderSetting.create({
          data: {
            userId: user.id,
            kind,
            timeOfDay: DEFAULT_REMINDER_TIME,
            days: JSON.stringify(EVERY_DAY),
            enabled: true,
            quietStart: "22:00",
            quietEnd: "06:00",
            timezone,
          },
        })
      }),
    )

    const reminders = await db.reminderSetting.findMany({
      where: { userId: user.id, kind: { in: [...DEFAULT_REMINDER_KINDS] } },
      orderBy: { kind: "asc" },
    })
    return ok({ reminders, defaultTime: DEFAULT_REMINDER_TIME, timezone })
  } catch (err) {
    return handleError(err)
  }
}
