import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp } from "@/lib/server-utils"
import { checkAdab } from "@/lib/adab"

/**
 * Class messages — the gentle communication channel inside a classroom.
 *  - Teachers write notes to the whole class (studentId null) or to one student.
 *  - Students may ask questions (kind "question") into their own thread.
 *  - Students see: class-wide notes + their own thread only. Notes to other
 *    students are never visible (privacy by construction).
 */

const BODY_MAX = 500
const KINDS = ["note", "question", "reply"]

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    const { id } = await ctx.params
    const cls = await db.classRoom.findUnique({ where: { id }, select: { id: true, teacherId: true } })
    if (!cls) return fail("Class not found", 404)
    const isTeacher = me.role === "ADMIN" || cls.teacherId === me.id

    if (!isTeacher) {
      const membership = await db.classMembership.findUnique({
        where: { classId_studentId: { classId: id, studentId: me.id } },
      })
      if (!membership || membership.status !== "active") return fail("Join the class to read its messages", 403)
    }

    const messages = await db.classMessage.findMany({
      where: isTeacher
        ? { classId: id }
        : { classId: id, OR: [{ studentId: null }, { studentId: me.id }] },
      include: { author: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    })
    return ok({
      isTeacher,
      messages: messages.map((m) => ({
        id: m.id,
        studentId: m.studentId,
        body: m.body,
        kind: m.kind,
        createdAt: m.createdAt,
        authorId: m.authorId,
        author: m.author.name ?? "Member",
        authorRole: m.author.role,
        mine: m.authorId === me.id,
      })),
    })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    if (!rateLimit(`message:${clientIp(req)}:${me.id}`, 20, 60_000)) {
      return fail("Sending too fast — take a breath", 429)
    }
    const { id } = await ctx.params
    const { body, studentId, kind } = (await req.json().catch(() => ({}))) as {
      body?: string
      studentId?: string | null
      kind?: string
    }
    const text = (body ?? "").trim()
    if (!text) return fail("Write a message first")
    if (text.length > BODY_MAX) return fail(`Messages are limited to ${BODY_MAX} characters`)
    const adab = checkAdab(text)
    if (!adab.ok) return fail(adab.error)

    const cls = await db.classRoom.findUnique({ where: { id }, select: { id: true, teacherId: true } })
    if (!cls) return fail("Class not found", 404)
    const isTeacher = me.role === "ADMIN" || cls.teacherId === me.id

    let safeKind = KINDS.includes(kind ?? "") ? kind! : "note"
    let targetStudentId: string | null = null

    if (isTeacher) {
      targetStudentId = studentId ?? null
      if (targetStudentId) {
        const member = await db.classMembership.findUnique({
          where: { classId_studentId: { classId: id, studentId: targetStudentId } },
        })
        if (!member) return fail("That student is not in this class", 400)
      }
    } else {
      const membership = await db.classMembership.findUnique({
        where: { classId_studentId: { classId: id, studentId: me.id } },
      })
      if (!membership || membership.status !== "active") return fail("Join the class to send messages", 403)
      if (safeKind !== "question") safeKind = "question" // students ask; teachers answer
      targetStudentId = me.id // student questions live in their own thread
    }

    const msg = await db.classMessage.create({
      data: { classId: id, studentId: targetStudentId, authorId: me.id, body: text, kind: safeKind },
    })
    return ok({ id: msg.id, createdAt: msg.createdAt, kind: msg.kind })
  } catch (err) {
    return handleError(err)
  }
}
