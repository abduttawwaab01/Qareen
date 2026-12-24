import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"
import { safeMeetingUrl } from "@/lib/meeting-links"

function clean(v: unknown, max: number): string {
  return String(v ?? "").trim().replace(/[<>]/g, "").slice(0, max)
}

function room(): string {
  const part = crypto.getRandomValues(new Uint8Array(8))
  return `Qareen-${Array.from(part, (b) => b.toString(36).padStart(2, "0")).join("")}`
}

/** Live classes: admins/teachers create; members browse. Link and Jitsi modes both supported. */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req)
    const settings = await getSettings()
    if (!settings.features.liveClasses) return ok({ classes: [], enabled: false })
    const classes = await db.liveClass.findMany({
      where: { isPublic: true, status: { in: ["SCHEDULED", "LIVE"] } },
      orderBy: [{ status: "asc" }, { startsAt: "asc" }, { createdAt: "desc" }],
      take: 50,
    })
    return ok({ classes, enabled: true })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireApprovedTeacher(req)
    const b = await readJson<Record<string, unknown>>(req)
    const title = clean(b.title, 160)
    if (!title) return fail("Class title is required")
    const provider = b.provider === "link" ? "link" : b.provider === "both" ? "both" : "jitsi"
    let joinUrl = safeMeetingUrl(b.joinUrl) || ""
    let embedUrl: string | null = null
    let roomName: string | null = null
    if (provider === "link") {
      if (!joinUrl) return fail("Enter a valid public https meeting link")
    } else if (provider === "jitsi") {
      roomName = clean(b.roomName, 100) || room()
      if (!/^[A-Za-z0-9_-]{3,100}$/.test(roomName)) return fail("Room name may only contain letters, numbers, - and _")
      joinUrl = `https://meet.jit.si/${roomName}`
      embedUrl = `https://meet.jit.si/${encodeURIComponent(roomName)}`
    } else {
      // External link (Google Meet/Zoom/etc.) plus an in-app Jitsi room.
      if (!joinUrl) return fail("Enter a valid public https meeting link")
      roomName = clean(b.roomName, 100) || room()
      if (!/^[A-Za-z0-9_-]{3,100}$/.test(roomName)) return fail("Room name may only contain letters, numbers, - and _")
      embedUrl = `https://meet.jit.si/${encodeURIComponent(roomName)}`
    }
    const created = await db.liveClass.create({
      data: {
        title,
        description: clean(b.description, 2000) || null,
        hostName: clean(b.hostName, 120) || me.name || "Qareen teacher",
        hostUserId: me.id,
        provider: provider === "both" ? "link" : provider,
        joinUrl,
        embedUrl,
        roomName,
        startsAt: b.startsAt ? new Date(String(b.startsAt)) : null,
        endsAt: b.endsAt ? new Date(String(b.endsAt)) : null,
        status: String(b.status ?? "SCHEDULED") === "LIVE" ? "LIVE" : "SCHEDULED",
        isPublic: b.isPublic !== false,
        createdById: me.id,
      },
    })
    return ok({ class: created })
  } catch (err) {
    return handleError(err)
  }
}
