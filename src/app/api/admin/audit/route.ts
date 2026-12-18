import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const logs = await db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 60 })
    return ok({ logs })
  } catch (err) {
    return handleError(err)
  }
}
