import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireApprovedTeacher(req)
    const classId = new URL(req.url).searchParams.get("classId")
    const assignments = await db.assignment.findMany({
      where: { teacherId: user.id, ...(classId ? { classId } : {}) },
      include: { progress: true },
      orderBy: { createdAt: "desc" },
    })
    return ok({ assignments })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApprovedTeacher(req)
    const body = await readJson<{ classId: string; title: string; kind: string; surahId?: number; fromAyah?: number; toAyah?: number; dueAt?: string }>(req)
    const cls = await db.classRoom.findFirst({ where: { id: body.classId, teacherId: user.id } })
    if (!cls) return fail("Class not found", 404)
    if (!["MEMORIZE", "READ", "QUIZ", "TAJWEED"].includes(body.kind)) return fail("Invalid assignment kind")
    const assignment = await db.assignment.create({
      data: {
        classId: cls.id,
        teacherId: user.id,
        title: body.title.slice(0, 120),
        kind: body.kind,
        surahId: body.surahId ?? null,
        fromAyah: body.fromAyah ?? null,
        toAyah: body.toAyah ?? null,
        dueAt: body.dueAt ? new Date(body.dueAt) : null,
      },
    })
    // create pending progress rows for active members
    const members = await db.classMembership.findMany({ where: { classId: cls.id, status: "active" } })
    if (members.length) {
      await db.assignmentProgress.createMany({
        data: members.map((m) => ({ assignmentId: assignment.id, studentId: m.studentId, status: "pending" })),
      })
    }
    return ok({ assignment })
  } catch (err) {
    return handleError(err)
  }
}

/** STUDENT: mark your own progress on an assignment (pending | in_progress | done). */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { assignmentId, status } = await readJson<{ assignmentId: string; status: string }>(req)
    if (!assignmentId) return fail("assignmentId is required")
    if (!["pending", "in_progress", "done"].includes(status)) return fail("Invalid status")
    const assignment = await db.assignment.findUnique({ where: { id: assignmentId }, include: { classRoom: true } })
    if (!assignment) return fail("Assignment not found", 404)
    const membership = await db.classMembership.findUnique({
      where: { classId_studentId: { classId: assignment.classId, studentId: user.id } },
    })
    if (!membership || membership.status !== "active") {
      return fail("You are not an active member of this class", 403)
    }
    const row = await db.assignmentProgress.upsert({
      where: { assignmentId_studentId: { assignmentId, studentId: user.id } },
      create: { assignmentId, studentId: user.id, status },
      update: { status },
    })
    return ok({ progress: row })
  } catch (err) {
    return handleError(err)
  }
}
