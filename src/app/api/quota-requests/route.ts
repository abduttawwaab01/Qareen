import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

/** Members request longer posts / extra uploads; only the super admin grants them. */
export async function GET(req: NextRequest) {
  try {
    const me = await requireUser(req)
    const requests = await db.uploadQuotaRequest.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 20 })
    return ok({ requests })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireUser(req)
    const b = await readJson<{ reason?: string; requestedMb?: number }>(req)
    const reason = String(b.reason ?? "").trim().replace(/[<>]/g, "").slice(0, 1000)
    if (reason.length < 10) return fail("Please explain what you need (at least 10 characters)")
    const r = await db.uploadQuotaRequest.create({
      data: { userId: me.id, reason, requestedMb: b.requestedMb ? Math.max(1, Math.min(500, Math.round(Number(b.requestedMb)))) : null },
    })
    return ok({ request: r })
  } catch (err) {
    return handleError(err)
  }
}
