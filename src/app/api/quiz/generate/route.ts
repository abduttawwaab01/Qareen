import { NextRequest } from "next/server"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { generateQuiz, generateDailyReview, type QuizKind } from "@/lib/quiz-engine"

const KINDS = ["mixed", "completeAyah", "nextWord", "nextAyah", "previousAyah", "continuePassage", "missingWord", "arrangeWords", "arrangeAyat", "identifySurah", "identifyJuz", "listening", "tajweed", "translationMatch", "dailyReview", "reciteAyah"]

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req).catch(() => null)
    const guest = !user
    const body = await readJson<{ kind: string; scope?: string; difficulty?: string; count?: number }>(req)
    const kind = KINDS.includes(body.kind) ? body.kind : "mixed"
    const difficulty = ["beginner", "intermediate", "advanced"].includes(body.difficulty ?? "") ? body.difficulty! : "beginner"
    const requestedCount = Math.max(3, Math.min(20, Number(body.count) || 8))
    let count = requestedCount
    if (guest) count = Math.min(count, 5) // guest sample limit
    let scope = body.scope ?? "all"
    if (scope.startsWith("range:")) {
      const [, fromRaw, toRaw] = scope.split(":")
      const from = Math.min(114, Math.max(1, Number(fromRaw) || 1))
      const to = Math.min(114, Math.max(from, Number(toRaw) || from))
      scope = `range:${from}:${to}`
    }

    if (kind === "dailyReview" || scope === "review") {
      if (!user) return fail("Sign in to review your own memorization", 401)
      const { questions, source } = await generateDailyReview(user.id, count)
      return ok({ questions, kind, difficulty, count: questions.length, source, guest: false })
    }

    const questions = await generateQuiz({
      kind: kind as QuizKind | "mixed",
      scope: scope as `surah:${number}` | `juz:${number}` | `range:${number}:${number}` | "all" | "review",
      difficulty: difficulty as "beginner" | "intermediate" | "advanced",
      count,
      guest,
    })
    if (!questions.length) return ok({ questions: [], kind, difficulty, count: 0, note: "Not enough verified material in this scope for this exercise type — try a wider scope.", guest })
    const note = guest && requestedCount > count ? `Guest quizzes are limited to ${count} questions. Sign in for the full quiz.` : undefined
    return ok({ questions, kind, difficulty, count: questions.length, guest, note })
  } catch (err) {
    return handleError(err)
  }
}
