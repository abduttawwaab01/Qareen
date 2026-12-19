import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"

/** Class detail: roster + per-student progress rollup (respecting data minimization). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApprovedTeacher(req)
    const { id } = await ctx.params
    const cls = await db.classRoom.findFirst({
      where: { id, teacherId: user.id },
      include: {
        memberships: { include: { student: { select: { id: true, name: true, email: true } } } },
        assignments: { orderBy: { createdAt: "desc" }, include: { progress: true } },
      },
    })
    if (!cls) return fail("Class not found", 404)

    const roster = await Promise.all(
      cls.memberships.map(async (m) => {
        const [passages, attempts, reading] = await Promise.all([
          db.hifzPassage.findMany({ where: { userId: m.studentId }, select: { status: true, toAyah: true, fromAyah: true, surahId: true } }),
          db.quizAttempt.aggregate({ where: { userId: m.studentId }, _avg: { accuracy: true }, _count: true }),
          db.readingProgress.findUnique({ where: { userId: m.studentId } }),
        ])
        return {
          membershipId: m.id,
          student: m.student,
          status: m.status,
          passages: passages.length,
          stablePassages: passages.filter((p) => p.status === "STABLE").length,
          ayatCovered: passages.reduce((s, p) => s + (p.toAyah - p.fromAyah + 1), 0),
          quizAccuracy: attempts._avg.accuracy ?? null,
          quizCount: attempts._count,
          lastRead: reading ? { surahId: reading.lastSurahId, ayah: reading.lastAyah } : null,
          // notes & personal reflections are NEVER shared with teachers (data minimization)
        }
      }),
    )
    return ok({ class: cls, roster })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApprovedTeacher(req)
    const { id } = await ctx.params
    await db.classRoom.deleteMany({ where: { id, teacherId: user.id } })
    await db.auditLog.create({ data: { actorId: user.id, actorEmail: user.email, action: "CLASS_DELETED", entity: "classroom", entityId: id, metaJson: "{}" } })
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
