import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

/** Admin storage overview for quota decisions. */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const now = new Date()
    const [uploads, activeUploads, totalBytes, pending] = await Promise.all([
      db.postMedia.count(),
      db.postMedia.count({ where: { post: { expiresAt: { gt: now } } } }),
      db.postMedia.aggregate({ _sum: { sizeBytes: true } }),
      db.uploadQuotaRequest.count({ where: { status: "PENDING" } }),
    ])
    return ok({ uploads, activeUploads, totalBytes: totalBytes._sum.sizeBytes ?? 0, pendingRequests: pending })
  } catch (err) {
    return handleError(err)
  }
}
