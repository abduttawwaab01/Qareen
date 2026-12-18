import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"

const STATUSES = ["SCHEDULED", "LIVE", "ENDED", "CANCELLED"]

function clean(v: unknown, max: number): string {
  return String(v ?? "").trim().replace(/[<>]/g, "").slice(0, max)
}

/** Admin approves/features/cancels live classes. */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const classes = await db.liveClass.findMany({ orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }], take: 100 })
    return ok({ classes })
  } catch (err) {
    return handleError(err)
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireUser(req, "ADMIN")
    const b = await readJson<{ id?: string; title?: string; status?: string; isPublic?: boolean }>(req)
    if (!b.id) return fail("Missing class id")
    if (b.status && !STATUSES.includes(b.status)) return fail("Unknown status")
    const c = await db.liveClass.update({
      where: { id: b.id },
      data: {
        title: b.title === undefined ? undefined : clean(b.title, 160),
        status: b.status,
        isPublic: b.isPublic,
      },
    })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "liveclass.update", entity: "LiveClass", entityId: c.id, metaJson: JSON.stringify({ status: b.status, isPublic: b.isPublic }) } })
    return ok({ class: c })
  } catch (err) {
    return handleError(err)
  }
}
