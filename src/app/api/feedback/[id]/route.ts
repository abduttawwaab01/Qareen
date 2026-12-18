import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"

/** Admin workflow for a single feedback item: status + admin note. */
const STATUSES = ["OPEN", "IN_REVIEW", "PLANNED", "DONE", "DECLINED"]

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req, "ADMIN")
    void me
    const { id } = await params
    const body = await req.json().catch(() => ({}) as Record<string, unknown>)

    const data: { status?: string; adminNote?: string } = {}
    if (typeof body.status === "string" && STATUSES.includes(body.status)) data.status = body.status
    if (typeof body.adminNote === "string") data.adminNote = body.adminNote.slice(0, 1000)
    if (!Object.keys(data).length) return fail("Nothing to update")

    const existing = await db.feedback.findUnique({ where: { id } })
    if (!existing) return fail("Feedback not found", 404)

    const row = await db.feedback.update({ where: { id }, data })
    return ok({ id: row.id, status: row.status, adminNote: row.adminNote, updatedAt: row.updatedAt })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req, "ADMIN")
    void me
    const { id } = await params
    const existing = await db.feedback.findUnique({ where: { id } })
    if (!existing) return fail("Feedback not found", 404)
    await db.feedback.delete({ where: { id } })
    return ok({ deleted: id })
  } catch (err) {
    return handleError(err)
  }
}
