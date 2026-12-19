import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin(req)
    const { userId, reason } = await readJson<{ userId: string; reason?: string }>(req)
    if (!userId) return fail("userId is required")
    const lock = await db.hifzFocusLock.findUnique({ where: { userId } })
    if (!lock || lock.clearedAt) return ok({ ok: true, cleared: false })
    await db.hifzFocusLock.update({ where: { userId }, data: { clearedAt: new Date(), clearedBy: admin.id, clearReason: (reason || "admin_reset").slice(0, 200) } })
    await db.auditLog.create({ data: { actorId: admin.id, actorEmail: admin.email, action: "hifz_focus.reset", entity: "HifzFocusLock", entityId: lock.id, metaJson: JSON.stringify({ userId, reason: reason || null }) } })
    return ok({ ok: true, cleared: true })
  } catch (err) { return handleError(err) }
}
