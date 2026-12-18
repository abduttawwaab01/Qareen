import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok, readJson, bumpDailyActivity } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const progress = await db.lessonProgress.findMany({ where: { userId: user.id } })
    return ok({ progress })
  } catch (err) {
    return handleError(err)
  }
}

/** Record a completed lesson assessment (score 0-3). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { lessonKey, score } = await readJson<{ lessonKey: string; score: number }>(req)
    const s = Math.max(0, Math.min(3, Math.round(score) || 0))
    const progress = await db.lessonProgress.upsert({
      where: { userId_lessonKey: { userId: user.id, lessonKey } },
      create: { userId: user.id, lessonKey, score: s },
      update: { score: Math.max(s, 0), completedAt: new Date() },
    })
    await bumpDailyActivity(user.id, "tajweedLessons", 1)
    return ok({ progress })
  } catch (err) {
    return handleError(err)
  }
}
