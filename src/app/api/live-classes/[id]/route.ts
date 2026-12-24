import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { safeMeetingUrl } from "@/lib/meeting-links"

function clean(v: unknown, max: number): string {
  return String(v ?? "").trim().replace(/[<>]/g, "").slice(0, max)
}

function room(): string {
  const part = crypto.getRandomValues(new Uint8Array(8))
  return `Qareen-${Array.from(part, (b) => b.toString(36).padStart(2, "0")).join("")}`
}

function canManage(user: { id: string; role: string }, row: { hostUserId: string | null; createdById: string | null }): boolean {
  return user.role === "ADMIN" || row.hostUserId === user.id || row.createdById === user.id
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireApprovedTeacher(req)
    const { id } = await ctx.params
    const existing = await db.liveClass.findUnique({ where: { id } })
    if (!existing) return fail("Class not found", 404)
    if (!canManage(me, existing)) return fail("You can only edit classes you created", 403)

    const b = await readJson<Record<string, unknown>>(req)
    const title = clean(b.title ?? existing.title, 160)
    if (!title) return fail("Class title is required")
    const provider = b.provider === "link" ? "link" : b.provider === "both" ? "both" : b.provider === "jitsi" ? "jitsi" : (existing.provider as string)
    let joinUrl = (b.joinUrl !== undefined ? safeMeetingUrl(b.joinUrl) : safeMeetingUrl(existing.joinUrl)) || ""
    let embedUrl = existing.embedUrl
    let roomName = existing.roomName

    if (provider === "link") {
      if (!joinUrl) return fail("Enter a valid public https meeting link")
      embedUrl = null
      roomName = null
    } else if (provider === "jitsi") {
      roomName = clean(b.roomName ?? existing.roomName ?? "", 100) || room()
      if (!/^[A-Za-z0-9_-]{3,100}$/.test(roomName)) return fail("Room name may only contain letters, numbers, - and _")
      joinUrl = `https://meet.jit.si/${roomName}`
      embedUrl = `https://meet.jit.si/${encodeURIComponent(roomName)}`
    } else {
      // both: external meeting link + in-app Jitsi room
      if (!joinUrl) return fail("Enter a valid public https meeting link")
      roomName = clean(b.roomName ?? existing.roomName ?? "", 100) || room()
      if (!/^[A-Za-z0-9_-]{3,100}$/.test(roomName)) return fail("Room name may only contain letters, numbers, - and _")
      embedUrl = `https://meet.jit.si/${encodeURIComponent(roomName)}`
    }

    const updated = await db.liveClass.update({
      where: { id },
      data: {
        title,
        description: clean(b.description ?? existing.description ?? "", 2000) || null,
        hostName: clean(b.hostName ?? existing.hostName ?? "", 120) || me.name || "Qareen teacher",
        provider: provider === "both" ? "link" : provider,
        joinUrl,
        embedUrl,
        roomName,
        startsAt: b.startsAt ? new Date(String(b.startsAt)) : b.startsAt === null ? null : existing.startsAt,
        endsAt: b.endsAt ? new Date(String(b.endsAt)) : b.endsAt === null ? null : existing.endsAt,
        status: ["SCHEDULED", "LIVE", "ENDED", "CANCELLED"].includes(String(b.status)) ? String(b.status) : existing.status,
        isPublic: typeof b.isPublic === "boolean" ? b.isPublic : existing.isPublic,
      },
    })
    return ok({ class: updated })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireApprovedTeacher(req)
    const { id } = await ctx.params
    const existing = await db.liveClass.findUnique({ where: { id } })
    if (!existing) return fail("Class not found", 404)
    if (!canManage(me, existing)) return fail("You can only delete classes you created", 403)
    await db.liveClass.delete({ where: { id } })
    return ok({ removed: true })
  } catch (err) {
    return handleError(err)
  }
}
