import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson, bumpDailyActivity } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"
import { syncHifzCertificates } from "@/lib/certificates"

/** Review queue: due passages, plus an explicit passage or free-practice pool. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const focusId = req.nextUrl.searchParams.get("passage")
    const free = req.nextUrl.searchParams.get("free") === "1"
    const [dueNow, upcoming, all] = await Promise.all([
      db.hifzPassage.findMany({
        where: { userId: user.id, dueDate: { lte: new Date() } },
        orderBy: [{ dueDate: "asc" }, { surahId: "asc" }, { fromAyah: "asc" }, { lapseCount: "desc" }],
      }),
      db.hifzPassage.findMany({
        where: { userId: user.id, dueDate: { gt: new Date() } },
        orderBy: [{ dueDate: "asc" }, { surahId: "asc" }, { fromAyah: "asc" }],
        take: 60,
      }),
      db.hifzPassage.findMany({
        where: { userId: user.id },
        orderBy: [{ dueDate: "asc" }, { surahId: "asc" }, { fromAyah: "asc" }, { lapseCount: "desc" }],
        take: 60,
      }),
    ])
    const focusPassage = focusId ? all.find((p) => p.id === focusId) ?? null : null
    return ok({
      dueNow,
      upcoming,
      freePassages: all,
      focusPassage,
      freePractice: free || !!focusPassage,
    })
  } catch (err) {
    return handleError(err)
  }
}

/** Grade a review: SM-2 derived scheduling + transparent result. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{
      passageId: string
      grade: "AGAIN" | "HARD" | "GOOD" | "EASY"
      confidence: number
      recite?: {
        score?: number
        passed?: boolean
        mistakes?: number
        wrongCount?: number
        skippedCount?: number
        unjudged?: boolean
        mode?: string
        transcript?: string
      } | null
    }>(req)
    if (!["AGAIN", "HARD", "GOOD", "EASY"].includes(body.grade)) return fail("Invalid grade")
    const passage = await db.hifzPassage.findFirst({ where: { id: body.passageId, userId: user.id } })
    if (!passage) return fail("Passage not found", 404)

    const recite = body.recite
    const recitePassed = typeof recite?.passed === "boolean" ? recite.passed : null
    const reciteUnjudged = recite?.unjudged === true
    const finalGrade = recitePassed === false ? "AGAIN" : body.grade
    const { scheduleReview } = await import("@/lib/srs")
    const result = scheduleReview(
      {
        ease: passage.ease,
        intervalDays: passage.intervalDays,
        timesReviewed: passage.timesReviewed,
        lapseCount: passage.lapseCount,
        confidence: Math.max(1, Math.min(5, Math.round(body.confidence || passage.confidence))),
      },
      finalGrade,
    )
    const [updated] = await Promise.all([
      db.hifzPassage.update({
        where: { id: passage.id },
        data: {
          ease: result.ease,
          intervalDays: result.intervalDays,
          dueDate: result.dueDate,
          status: result.status,
          needsRevision: result.needsRevision,
          lapseCount: result.lapseCount,
          timesReviewed: { increment: 1 },
          lastReviewedAt: new Date(),
          confidence: Math.max(1, Math.min(5, Math.round(body.confidence || passage.confidence))),
        },
      }),
      db.reviewLog.create({
        data: {
          passageId: passage.id,
          userId: user.id,
          grade: finalGrade,
          confidence: Math.max(1, Math.min(5, Math.round(body.confidence || passage.confidence))),
          prevInterval: passage.intervalDays,
          newInterval: result.intervalDays,
          ...(recite
            ? {
                reciteScore: typeof recite.score === "number" ? Math.max(0, Math.min(1, recite.score)) : null,
                recitePassed,
                reciteMistakes: typeof recite.mistakes === "number" ? Math.max(0, Math.min(500, Math.round(recite.mistakes))) : null,
                reciteWrongCount: typeof recite.wrongCount === "number" ? Math.max(0, Math.min(500, Math.round(recite.wrongCount))) : null,
                reciteSkippedCount: typeof recite.skippedCount === "number" ? Math.max(0, Math.min(500, Math.round(recite.skippedCount))) : null,
                reciteMode: typeof recite.mode === "string" ? recite.mode.slice(0, 20) : null,
                reciteTranscript: typeof recite.transcript === "string" ? recite.transcript.slice(0, 1000) : null,
              }
            : {}),
        },
      }),
      bumpDailyActivity(user.id, "revisionsDone", 1),
    ])

    // A passage reaching STABLE may complete a surah, juz or the whole Qur'an.
    let awards: Awaited<ReturnType<typeof syncHifzCertificates>>["newlyIssued"] = []
    if (result.status === "STABLE") {
      try {
        const synced = await syncHifzCertificates(user.id, await getSettings())
        awards = synced.newlyIssued
      } catch (err) {
        // Certificate sync must never block a successful revision.
        console.error("[qareen-certificate] sync after review failed", err)
      }
    }

    const daysIn = Math.round(result.intervalDays * 10) / 10
    const nextIn = result.intervalDays < 1 ? `${Math.max(10, Math.round(result.intervalDays * 24 * 60))} minutes` : `${daysIn} day${daysIn === 1 ? "" : "s"}`
    return ok({
      passage: updated,
      schedule: {
        nextReview: result.dueDate,
        nextReviewIn: nextIn,
        status: result.status,
        ease: Math.round(result.ease * 100) / 100,
      },
      awards,
      recitePassed,
      encouragement:
        reciteUnjudged
          ? "The recitation was heard but could not be checked automatically — this ayah is scheduled again shortly, in sha Allah."
          : recitePassed === false
            ? "A few words were flagged — this ayah is scheduled again shortly so you can recite it cleanly. You'll get it, in sha Allah."
          : finalGrade === "AGAIN"
            ? "That is completely normal — this passage is scheduled again shortly, and it will stick with gentle repetition."
            : finalGrade === "HARD"
              ? "Well done for the honest self-assessment. A shorter interval will help solidify it."
              : "Beautiful progress — your revision schedule has been updated.",
    })
  } catch (err) {
    return handleError(err)
  }
}
