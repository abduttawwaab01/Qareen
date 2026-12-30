import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"
import { syncHifzCertificates } from "@/lib/certificates"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const passages = await db.hifzPassage.findMany({
      where: { userId: user.id },
      orderBy: [{ dueDate: "asc" }, { surahId: "asc" }, { fromAyah: "asc" }],
    })
    return ok({ passages })
  } catch (err) {
    return handleError(err)
  }
}

/** Add ad-hoc ayat to the hifz tracker as one-ayah sessions. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{ surahId: number; fromAyah: number; toAyah: number }>(req)
    const surah = await db.surah.findUnique({ where: { id: Number(body.surahId) } })
    if (!surah) return fail("Invalid surah")
    const from = Math.max(1, Number(body.fromAyah) || 1)
    const to = Math.min(surah.ayahCount, Number(body.toAyah) || from)
    if (from > to) return fail("Invalid range")
    const rows = [] as { userId: string; surahId: number; fromAyah: number; toAyah: number; status: string; dueDate: Date }[]
    for (let a = from; a <= to; a += 1) {
      rows.push({ userId: user.id, surahId: surah.id, fromAyah: a, toAyah: a, status: "NEW", dueDate: new Date() })
    }
    await db.hifzPassage.createMany({ data: rows, skipDuplicates: true })
    const passages = await db.hifzPassage.findMany({
      where: { userId: user.id, surahId: surah.id, fromAyah: { gte: from, lte: to }, toAyah: { gte: from, lte: to } },
      orderBy: [{ fromAyah: "asc" }],
    })
    return ok({ passages, passage: passages[0] ?? null, created: passages.length })
  } catch (err) {
    return handleError(err)
  }
}

/** Self-declare stability ("I know this passage well") — transparent override. */
export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { id, confidence } = await readJson<{ id: string; confidence?: number }>(req)
    const passage = await db.hifzPassage.findFirst({ where: { id, userId: user.id } })
    if (!passage) return fail("Passage not found", 404)
    const { markStable } = await import("@/lib/srs")
    const result = markStable({
      ease: passage.ease,
      intervalDays: passage.intervalDays,
      timesReviewed: passage.timesReviewed,
      lapseCount: passage.lapseCount,
      confidence: confidence ?? passage.confidence,
    })
    const updated = await db.hifzPassage.update({
      where: { id: passage.id },
      data: {
        status: "STABLE",
        needsRevision: false,
        ease: result.ease,
        intervalDays: result.intervalDays,
        dueDate: result.dueDate,
        lastReviewedAt: new Date(),
        confidence: Math.max(1, Math.min(5, Math.round(confidence ?? passage.confidence))),
      },
    })
    let awards: Awaited<ReturnType<typeof syncHifzCertificates>>["newlyIssued"] = []
    try {
      const synced = await syncHifzCertificates(user.id, await getSettings())
      awards = synced.newlyIssued
    } catch (err) {
      console.error("[qareen-certificate] sync after mark-stable failed", err)
    }
    return ok({ passage: updated, awards })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { id } = await readJson<{ id: string }>(req)
    await db.hifzPassage.deleteMany({ where: { id, userId: user.id } })
    return ok({ removed: true })
  } catch (err) {
    return handleError(err)
  }
}
