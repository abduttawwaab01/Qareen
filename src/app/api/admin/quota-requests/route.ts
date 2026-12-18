import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

/** Super admin reviews requests for extra upload/quota/time beyond free limits. */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const status = new URL(req.url).searchParams.get("status") ?? ""
    const requests = await db.uploadQuotaRequest.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
    })
    const users = await db.user.findMany({
      where: { id: { in: requests.map((r) => r.userId) } },
      select: { id: true, email: true, name: true },
    })
    const byId = new Map(users.map((u) => [u.id, { email: u.email, name: u.name }]))
    return ok({ requests: requests.map((r) => ({ ...r, user: byId.get(r.userId) ?? { email: "unknown", name: null } })) })
  } catch (err) {
    return handleError(err)
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireUser(req, "ADMIN")
    const b = await readJson<{ id?: string; status?: string; adminNote?: string }>(req)
    if (!b.id || !["APPROVED", "REJECTED"].includes(String(b.status))) return fail("id and status (APPROVED|REJECTED) are required")
    const r = await db.uploadQuotaRequest.update({
      where: { id: b.id },
      data: { status: String(b.status), adminNote: String(b.adminNote ?? "").slice(0, 1000) || null, resolvedAt: new Date(), resolvedBy: actor.id },
    })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "quota.resolve", entity: "UploadQuotaRequest", entityId: r.id, metaJson: JSON.stringify({ status: r.status }) } })
    return ok({ request: r })
  } catch (err) {
    return handleError(err)
  }
}
