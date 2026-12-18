import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const notes = await db.note.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" } })
    return ok({ notes })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { surahId, ayahNumber, body } = await readJson<{ surahId: number; ayahNumber: number; body: string }>(req)
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114 || !Number.isInteger(ayahNumber)) return fail("Invalid surah/ayah")
    const text = (body ?? "").trim().slice(0, 4000)
    if (!text) return fail("Note cannot be empty")
    const existing = await db.note.findFirst({ where: { userId: user.id, surahId, ayahNumber } })
    const note = existing
      ? await db.note.update({ where: { id: existing.id }, data: { body: text } })
      : await db.note.create({ data: { userId: user.id, surahId, ayahNumber, body: text } })
    return ok({ note })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { id } = await readJson<{ id: string }>(req)
    await db.note.deleteMany({ where: { id, userId: user.id } }) // ownership enforced
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
