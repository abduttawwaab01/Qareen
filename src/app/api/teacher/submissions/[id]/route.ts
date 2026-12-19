import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"
import { checkAdab } from "@/lib/adab"
import { removeMediaFile } from "@/lib/media"

/** Review (PATCH) or withdraw (DELETE) a recitation submission. */

const FEEDBACK_MAX = 500
const VERDICTS = ["APPROVED", "NEEDS_WORK"]

async function loadForTeacherOrAdmin(id: string, userId: string, isAdmin: boolean) {
  const sub = await db.recitationSubmission.findUnique({
    where: { id },
    include: { classRoom: { select: { teacherId: true } } },
  })
  if (!sub) return { error: fail("Submission not found", 404) }
  if (!isAdmin && sub.classRoom.teacherId !== userId) return { error: fail("This submission is not in your classroom", 403) }
  return { sub }
}

/** Teacher (or admin) reviews a take: verdict + gentle written feedback. */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireApprovedTeacher(req)
    const { id } = await ctx.params
    const { verdict, feedback } = (await req.json().catch(() => ({}))) as { verdict?: string; feedback?: string }
    if (!verdict || !VERDICTS.includes(verdict)) return fail("Verdict must be APPROVED or NEEDS_WORK")
    const text = (feedback ?? "").trim()
    if (text.length > FEEDBACK_MAX) return fail(`Feedback is limited to ${FEEDBACK_MAX} characters`)
    const adab = checkAdab(text)
    if (!adab.ok) return fail(adab.error)

    const found = await loadForTeacherOrAdmin(id, me.id, me.role === "ADMIN")
    if ("error" in found) return found.error
    const sub = found.sub!

    const updated = await db.recitationSubmission.update({
      where: { id },
      data: { status: "REVIEWED", verdict, feedback: text || null, reviewedAt: new Date() },
    })
    await db.auditLog.create({
      data: {
        actorId: me.id,
        actorEmail: me.email,
        action: "SUBMISSION_REVIEWED",
        entity: "recitation_submission",
        entityId: id,
        metaJson: JSON.stringify({ verdict, studentId: sub.studentId, classId: sub.classId }),
      },
    })
    return ok({ id: updated.id, status: updated.status, verdict: updated.verdict, feedback: updated.feedback, reviewedAt: updated.reviewedAt })
  } catch (err) {
    return handleError(err)
  }
}

/** Student withdraws their own take; teacher/admin may remove any in their class. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    const { id } = await ctx.params
    const sub = await db.recitationSubmission.findUnique({
      where: { id },
      include: { classRoom: { select: { teacherId: true } } },
    })
    if (!sub) return fail("Submission not found", 404)
    const isOwner = sub.studentId === me.id
    const isTeacher = me.role === "ADMIN" || sub.classRoom.teacherId === me.id
    if (!isOwner && !isTeacher) return fail("Not permitted", 403)

    await db.recitationSubmission.delete({ where: { id } })
    await removeMediaFile(sub.mediaPath)
    if (isTeacher && !isOwner) {
      await db.auditLog.create({
        data: {
          actorId: me.id,
          actorEmail: me.email,
          action: "SUBMISSION_DELETED",
          entity: "recitation_submission",
          entityId: id,
          metaJson: JSON.stringify({ studentId: sub.studentId, classId: sub.classId }),
        },
      })
    }
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
