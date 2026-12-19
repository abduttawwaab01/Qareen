import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, requireApprovedTeacher } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

export async function GET(req: NextRequest) {
  try {
    const user = await requireApprovedTeacher(req)
    const classes = await db.classRoom.findMany({
      where: { teacherId: user.id },
      include: { memberships: { include: { student: { select: { id: true, name: true, email: true } } } }, assignments: { select: { id: true, title: true, dueAt: true } } },
      orderBy: { createdAt: "desc" },
    })
    return ok({ classes })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApprovedTeacher(req)
    const { name, description } = await readJson<{ name: string; description?: string }>(req)
    if (!name || name.trim().length < 2) return fail("Class name is required")
    const inviteCode = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("")
    const cls = await db.classRoom.create({
      data: { teacherId: user.id, name: name.trim().slice(0, 80), description: description?.slice(0, 300), inviteCode },
    })
    await db.auditLog.create({
      data: { actorId: user.id, actorEmail: user.email, action: "CLASS_CREATED", entity: "classroom", entityId: cls.id, metaJson: JSON.stringify({ name: cls.name }) },
    })
    return ok({ class: cls })
  } catch (err) {
    return handleError(err)
  }
}
