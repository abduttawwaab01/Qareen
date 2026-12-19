import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError } from "@/lib/server-utils"
import { readMediaResponse } from "@/lib/media"

/**
 * Stream a submitted recitation take. Only the student who recorded it, the
 * class teacher, or an admin may listen — files are never publicly static.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    const { id } = await ctx.params
    const sub = await db.recitationSubmission.findUnique({
      where: { id },
      include: { classRoom: { select: { teacherId: true } } },
    })
    if (!sub) return fail("Submission not found", 404)
    const allowed =
      me.role === "ADMIN" ||
      sub.studentId === me.id ||
      sub.classRoom.teacherId === me.id
    if (!allowed) return fail("Submission not found", 404)

    const res = await readMediaResponse(sub.mediaPath, sub.mediaMime, req, "private, max-age=300")
    if (!res) return fail("The recording file is no longer available", 404)
    return res
  } catch (err) {
    return handleError(err)
  }
}
