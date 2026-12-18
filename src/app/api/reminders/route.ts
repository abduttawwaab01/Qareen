import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok, readJson } from "@/lib/server-utils"

const KINDS = ["reading", "memorization", "revision", "tajweed", "session-incomplete"]

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const reminders = await db.reminderSetting.findMany({ where: { userId: user.id } })
    return ok({
      reminders,
      capabilityNote:
        "Reminders are stored with your account and surfaced in your dashboard. Device push notifications require the Android app (FCM) or a browser Push subscription — documented in docs/BACKLOG.md as pending provider wiring. No guilt-inducing copy is ever sent.",
    })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{ kind: string; timeOfDay?: string; days?: number[]; enabled?: boolean; quietStart?: string; quietEnd?: string }>(req)
    if (!KINDS.includes(body.kind)) return handleError(new Error("Unknown reminder kind"))
    const time = /^\d{2}:\d{2}$/.test(body.timeOfDay ?? "") ? body.timeOfDay! : "08:00"
    const quietStart = /^\d{2}:\d{2}$/.test(body.quietStart ?? "") ? body.quietStart! : "22:00"
    const quietEnd = /^\d{2}:\d{2}$/.test(body.quietEnd ?? "") ? body.quietEnd! : "06:00"
    const days = Array.isArray(body.days) ? body.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [1, 2, 3, 4, 5, 6, 0]
    const data = {
      timeOfDay: time,
      quietStart,
      quietEnd,
      days: JSON.stringify(days),
      enabled: typeof body.enabled === "boolean" ? body.enabled : true,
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
