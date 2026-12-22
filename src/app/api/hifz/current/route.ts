import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

/**
 * The surah the learner is currently memorizing. Used by the "follow my
 * memorization" quiz scope and by settings so quizzes do not drift to a
 * different passage.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const plan = await db.hifzPlan.findFirst({
      where: { userId: user.id, isActive: true },
      include: { passages: { orderBy: [{ dueDate: "asc" }] } },
      orderBy: { createdAt: "desc" },
    })
    if (plan) {
      const passage = plan.passages.find((p) => p.status !== "STABLE") ?? plan.passages[0]
      if (passage) {
        return ok({
          surahId: passage.surahId,
          source: "active_hifz_plan",
          planId: plan.id,
          passageId: passage.id,
        })
      }
    }
    const recent = await db.hifzPassage.findFirst({
      where: { userId: user.id },
      orderBy: [{ lastReviewedAt: "desc" }, { dueDate: "desc" }],
    })
    return ok({
      surahId: recent?.surahId ?? null,
      source: recent ? "recent_hifz_passage" : "no_hifz_passage",
      passageId: recent?.id ?? null,
    })
  } catch (err) {
    return handleError(err)
  }
}
