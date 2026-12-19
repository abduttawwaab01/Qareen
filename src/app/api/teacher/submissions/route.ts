import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp } from "@/lib/server-utils"
import { checkAdab } from "@/lib/adab"
import { mediaKindFor, saveMediaFile, removeMediaFile, MAX_MEDIA_BYTES } from "@/lib/media"

/**
 * Recitation submissions — the heart of the teacher⇄student loop.
 * A student records (or uploads) a take, attaches it to their class (optionally
 * to a specific assignment), and the teacher listens, then returns a verdict
 * (APPROVED / NEEDS_WORK) with kind, written feedback.
 *
 * Files live on disk under db/media and stream only to the student, the class
 * teacher, or an admin (see submissions/[id]/media). Nothing is public.
 */

const NOTE_MAX = 300

export async function GET(req: NextRequest) {
  try {
    const me = await requireUser(req)
    const url = new URL(req.url)
    const statusFilter = url.searchParams.get("status")
    const classId = url.searchParams.get("classId")

    if (me.role === "TEACHER" || me.role === "ADMIN") {
      const subs = await db.recitationSubmission.findMany({
        where: {
          ...(classId ? { classId } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(me.role === "TEACHER" ? { classRoom: { teacherId: me.id } } : {}),
        },
        include: {
          student: { select: { id: true, name: true, email: true } },
          assignment: { select: { id: true, title: true, surahId: true, fromAyah: true, toAyah: true } },
          classRoom: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
      return ok({
        role: "teacher",
        submissions: subs.map((s) => ({
          id: s.id,
          classId: s.classId,
          className: s.classRoom.name,
          assignment: s.assignment,
          student: s.student,
          status: s.status,
          verdict: s.verdict,
          feedback: s.feedback,
          note: s.note,
          media: { kind: s.mediaKind, mimeType: s.mediaMime, sizeBytes: s.mediaSize },
          createdAt: s.createdAt,
          reviewedAt: s.reviewedAt,
        })),
      })
    }

    // students see their own submissions with the teacher's feedback
    const subs = await db.recitationSubmission.findMany({
      where: { studentId: me.id, ...(statusFilter ? { status: statusFilter } : {}) },
      include: {
        assignment: { select: { id: true, title: true, surahId: true, fromAyah: true, toAyah: true } },
        classRoom: { select: { id: true, name: true, teacher: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    })
    return ok({
      role: "student",
      submissions: subs.map((s) => ({
        id: s.id,
        classId: s.classId,
        className: s.classRoom.name,
        teacher: s.classRoom.teacher?.name ?? "Teacher",
        assignment: s.assignment,
        status: s.status,
        verdict: s.verdict,
        feedback: s.feedback,
        note: s.note,
        media: { kind: s.mediaKind, mimeType: s.mediaMime, sizeBytes: s.mediaSize },
        createdAt: s.createdAt,
        reviewedAt: s.reviewedAt,
      })),
    })
  } catch (err) {
    return handleError(err)
  }
}

/** Student submits a recitation take (multipart: media file + classId + assignmentId? + note?). */
export async function POST(req: NextRequest) {
  try {
    const me = await requireUser(req)
    if (!rateLimit(`submission:${clientIp(req)}:${me.id}`, 10, 60_000)) {
      return fail("Uploading too fast — take a breath", 429)
    }

    const fd = await req.formData()
    const classId = String(fd.get("classId") ?? "")
    const assignmentId = String(fd.get("assignmentId") ?? "") || null
    const note = String(fd.get("note") ?? "").trim()
    const file = fd.get("media")
    if (!classId) return fail("classId is required")
    if (note.length > NOTE_MAX) return fail(`Notes are limited to ${NOTE_MAX} characters`)
    const adab = checkAdab(note)
    if (!adab.ok) return fail(adab.error)
    if (!(file instanceof File) || file.size === 0) return fail("Attach your recitation recording (audio or video)")

    const membership = await db.classMembership.findUnique({
      where: { classId_studentId: { classId, studentId: me.id } },
    })
    if (!membership || membership.status !== "active") return fail("Join the class before submitting recitations", 403)

    if (assignmentId) {
      const assignment = await db.assignment.findUnique({ where: { id: assignmentId } })
      if (!assignment || assignment.classId !== classId) return fail("That assignment does not belong to this class", 400)
    }

    const mime = (file.type || "").split(";")[0].trim().toLowerCase()
    const mKind = mediaKindFor(file.type || mime)
    if (!mKind || mKind === "image") return fail("Recitations attach as audio or video (webm, mp4, mp3, ogg, wav).")
    if (file.size > MAX_MEDIA_BYTES) return fail(`Recordings are limited to ${Math.round(MAX_MEDIA_BYTES / 1024 / 1024)} MB — keep each take short and beautiful`)
    if (file.size < 512) return fail("That recording seems empty — please try again")

    const buf = Buffer.from(await file.arrayBuffer())
    const mediaPath = await saveMediaFile(buf, mime || "audio/webm")

    try {
      const sub = await db.recitationSubmission.create({
        data: {
          classId,
          assignmentId,
          studentId: me.id,
          note: note || null,
          mediaKind: mKind,
          mediaMime: mime || "audio/webm",
          mediaSize: buf.length,
          mediaPath,
        },
      })
      return ok({
        id: sub.id,
        status: sub.status,
        media: { kind: mKind, mimeType: sub.mediaMime, sizeBytes: sub.mediaSize },
        createdAt: sub.createdAt,
      })
    } catch (e) {
      await removeMediaFile(mediaPath) // never orphan files on storage
      throw e
    }
  } catch (err) {
    return handleError(err)
  }
}
