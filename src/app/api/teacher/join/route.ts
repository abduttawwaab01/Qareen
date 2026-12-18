import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

/** Learner joins a class with an invite code. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { code } = await readJson<{ code: string }>(req)
    const cls = await db.classRoom.findUnique({ where: { inviteCode: code?.toUpperCase().trim() } })
    if (!cls) return fail("No class found for this invite code", 404)
    const membership = await db.classMembership.upsert({
      where: { classId_studentId: { classId: cls.id, studentId: user.id } },
      create: { classId: cls.id, studentId: user.id, status: "active" },
      update: { status: "active" },
    })
    return ok({ class: { id: cls.id, name: cls.name, teacherId: cls.teacherId }, membership })
  } catch (err) {
    return handleError(err)
  }
}

/** Learner's own classes + assignments. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const memberships = await db.classMembership.findMany({
      where: { studentId: user.id },
      include: { classRoom: { include: { teacher: { select: { name: true } } } } },
    })
    // assignments fetched separately (nested multi-include trips TS excess-property checks)
    const classIds = memberships.map((m) => m.classId)
    const assignments = classIds.length
      ? await db.assignment.findMany({ where: { classId: { in: classIds } }, include: { progress: { where: { studentId: user.id } } }, orderBy: { createdAt: "desc" } })
      : []
    return ok({
      classes: memberships.map((m) => ({
        id: m.classRoom.id,
        name: m.classRoom.name,
        teacher: m.classRoom.teacher?.name ?? "Teacher",
        status: m.status,
        assignments: assignments.filter((a) => a.classId === m.classId).map((a) => ({
          id: a.id, title: a.title, kind: a.kind, surahId: a.surahId, fromAyah: a.fromAyah, toAyah: a.toAyah, dueAt: a.dueAt,
          myStatus: a.progress[0]?.status ?? "pending",
        })),
      })),
    })
  } catch (err) {
    return handleError(err)
  }
}

/** Learner marks an assignment done / in progress. */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { assignmentId, status, ayahCompleted } = await readJson<{ assignmentId: string; status: string; ayahCompleted?: number }>(req)
    if (!["pending", "in_progress", "done"].includes(status)) return fail("Invalid status")
    const assignment = await db.assignment.findUnique({ where: { id: assignmentId } })
    if (!assignment) return fail("Assignment not found", 404)
    const member = await db.classMembership.findUnique({ where: { classId_studentId: { classId: assignment.classId, studentId: user.id } } })
    if (!member || member.status !== "active") return fail("You are not enrolled in this class", 403)
    const progress = await db.assignmentProgress.upsert({
      where: { assignmentId_studentId: { assignmentId, studentId: user.id } },
      create: { assignmentId, studentId: user.id, status, ayahCompleted: ayahCompleted ?? 0 },
      update: { status, ayahCompleted: ayahCompleted ?? undefined },
    })
    return ok({ progress })
  } catch (err) {
    return handleError(err)
  }
}

/** Learner leaves a class. */
export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { classId } = await readJson<{ classId: string }>(req)
    if (!classId) return fail("classId is required")
    const membership = await db.classMembership.findUnique({
      where: { classId_studentId: { classId, studentId: user.id } },
    })
    if (!membership) return fail("You are not a member of this class", 404)
    await db.classMembership.delete({ where: { id: membership.id } })
    return ok({ left: true })
  } catch (err) {
    return handleError(err)
  }
}
