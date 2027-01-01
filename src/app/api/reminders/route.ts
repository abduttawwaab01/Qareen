import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok, readJson } from "@/lib/server-utils"
import { safeTimezone } from "@/lib/reminder-schedule"
import { defaultReminderTime } from "@/lib/reminder-defaults"

const KINDS = ["reading", "memorization", "revision", "tajweed", "session-incomplete"]

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const reminders = await db.reminderSetting.findMany({ where: { userId: user.id }, orderBy: { kind: "asc" } })
    return ok({ reminders })
  } catch (err) {
    return handleError(err)
  }
}

function validTime(value: unknown, fallback: string): string {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? "")) ? String(value) : fallback
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{
      kind: string
      timeOfDay?: string
      days?: number[]
      enabled?: boolean
      quietStart?: string
      quietEnd?: string
      timezone?: string
    }>(req)
    if (!KINDS.includes(body.kind)) return handleError(new Error("Unknown reminder kind"))
    const time = validTime(body.timeOfDay, defaultReminderTime(body.kind))
    const quietStart = validTime(body.quietStart, "22:00")
    const quietEnd = validTime(body.quietEnd, "06:00")
    const days = Array.isArray(body.days)
      ? Array.from(new Set(body.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
      : [1, 2, 3, 4, 5, 6, 0]
    const data = {
      timeOfDay: time,
      quietStart,
      quietEnd,
      days: JSON.stringify(days),
      enabled: typeof body.enabled === "boolean" ? body.enabled : true,
      ...(body.timezone ? { timezone: safeTimezone(body.timezone) } : {}),
    }
    const reminder = await db.reminderSetting.upsert({
      where: { userId_kind: { userId: user.id, kind: body.kind } },
      create: { userId: user.id, kind: body.kind, ...data },
      update: data,
    })
    return ok({ reminder })
  } catch (err) {
    return handleError(err)
  }
}
