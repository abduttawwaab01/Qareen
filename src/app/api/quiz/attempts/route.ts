import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson, bumpDailyActivity } from "@/lib/server-utils"

type LoggedQuestion = {
  kind: string
  surahId?: number
  ayahNumber?: number
  correctIndex?: number
  correctOrder?: number[]
  userAnswer?: number
  userOrder?: number[]
  isCorrect?: boolean
  responseMs?: number
  hintUsed?: boolean
  recite?: {
    score?: number
    passed?: boolean
    mistakes?: number
    wrongCount?: number
    skippedCount?: number
    mode?: string
    transcript?: string
  }
}

/** Save an attempt. isCorrect is recomputed server-side from the answer data. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{
      kind: string
      scope: string
      difficulty: string
      durationMs: number
      source?: string
      questions: LoggedQuestion[]
    }>(req)
    if (!Array.isArray(body.questions) || body.questions.length === 0) return fail("No questions to save")
    if (body.questions.length > 30) return fail("Attempt too large")

    const graded = body.questions.map((q) => {
      let isCorrect = false
      if (q.kind === "reciteAyah" && q.recite) {
        const score = typeof q.recite.score === "number" ? Math.max(0, Math.min(1, q.recite.score)) : 0
        isCorrect = q.recite.passed === true && score >= 0.9
        return { ...q, recite: { ...q.recite, score }, isCorrect }
      }
      const expectedOrder = q.correctOrder
      if (Array.isArray(expectedOrder)) {
        isCorrect =
          Array.isArray(q.userOrder) &&
          q.userOrder.length === expectedOrder.length &&
          q.userOrder.every((v, i) => v === expectedOrder[i])
      } else if (typeof q.correctIndex === "number") {
        isCorrect = q.userAnswer === q.correctIndex
      }
      return { ...q, isCorrect }
    })
    const correct = graded.filter((q) => q.isCorrect).length
    const total = graded.length
    const accuracy = Math.round((correct / total) * 1000) / 10

    const attempt = await db.quizAttempt.create({
      data: {
        userId: user.id,
        kind: body.kind.slice(0, 40),
        scope: (body.scope ?? "all").slice(0, 40),
        difficulty: body.difficulty?.slice(0, 20) ?? "beginner",
        total,
        correct,
        accuracy,
        durationMs: Math.max(0, Math.min(3_600_000, Math.round(body.durationMs ?? 0))),
        questionsJson: JSON.stringify(graded),
      },
    })
    await bumpDailyActivity(user.id, "quizzesTaken", 1)
    return ok({
      attemptId: attempt.id,
      total,
      correct,
      accuracy,
      encouragement:
        accuracy >= 80
          ? "Excellent recall — your practice is bearing fruit."
          : accuracy >= 50
            ? "A solid effort. The review below gently shows each answer from the verified text."
            : "Every attempt builds memory. Review the answers below and try again whenever you are ready.",
    })
  } catch (err) {
    return handleError(err)
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const attempts = await db.quizAttempt.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20 })
    return ok({ attempts })
  } catch (err) {
    return handleError(err)
  }
}
