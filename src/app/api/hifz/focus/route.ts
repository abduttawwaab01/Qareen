import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const lock = await db.hifzFocusLock.findUnique({ where: { userId: user.id } })
    if (!lock || lock.clearedAt) return ok({ lock: null })
    return ok({ lock: { ...lock, queue: JSON.parse(lock.queueJson || "[]"), completed: JSON.parse(lock.completedJson || "[]") } })
  } catch (err) { return handleError(err) }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{ sessionId: string; queue: string[]; currentIndex?: number; completed?: string[] }>(req)
    if (!body.sessionId) return fail("sessionId is required")
    const queue = Array.isArray(body.queue) ? body.queue.filter(Boolean).slice(0, 100) : []
    const completed = Array.isArray(body.completed) ? body.completed.filter(Boolean).slice(0, 100) : []
    const currentIndex = Math.max(0, Math.min(Number(body.currentIndex ?? 0), Math.max(queue.length - 1, 0)))
    const lock = await db.hifzFocusLock.upsert({
      where: { userId: user.id },
      create: { userId: user.id, sessionId: body.sessionId, queueJson: JSON.stringify(queue), completedJson: JSON.stringify(completed), currentIndex, clearedAt: null, clearedBy: null, clearReason: null },
      update: { sessionId: body.sessionId, queueJson: JSON.stringify(queue), completedJson: JSON.stringify(completed), currentIndex, clearedAt: null, clearedBy: null, clearReason: null },
    })
    return ok({ lock: { ...lock, queue, completed } })
  } catch (err) { return handleError(err) }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    await db.hifzFocusLock.updateMany({ where: { userId: user.id, clearedAt: null }, data: { clearedAt: new Date(), clearReason: "completed" } })
    return ok({ ok: true })
  } catch (err) { return handleError(err) }
}
