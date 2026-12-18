import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const lessons = await db.tajweedLesson.findMany({
      orderBy: [{ moduleKey: "asc" }, { orderIndex: "asc" }],
      select: { id: true, moduleKey: true, moduleTitle: true, orderIndex: true, title: true, reviewStatus: true, isPublished: true, riwayah: true },
    })
    return ok({ lessons })
  } catch (err) {
    return handleError(err)
  }
}

/** Publish / unpublish a lesson (audit-logged). Review status must be set by a qualified reviewer. */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req, "ADMIN")
    const { id, isPublished, reviewStatus } = await readJson<{ id: string; isPublished?: boolean; reviewStatus?: string }>(req)
    const lesson = await db.tajweedLesson.findUnique({ where: { id } })
    if (!lesson) return fail("Lesson not found", 404)
    const data: { isPublished?: boolean; reviewStatus?: string } = {}
    if (typeof isPublished === "boolean") data.isPublished = isPublished
    if (reviewStatus && ["awaiting_scholarly_review", "reviewed_scholarly"].includes(reviewStatus)) data.reviewStatus = reviewStatus
    const updated = await db.tajweedLesson.update({ where: { id }, data })
    await db.auditLog.create({
      data: { actorId: user.id, actorEmail: user.email, action: "LESSON_UPDATED", entity: "tajweed-lesson", entityId: id, metaJson: JSON.stringify(data) },
    })
    return ok({ lesson: updated })
  } catch (err) {
    return handleError(err)
  }
}
