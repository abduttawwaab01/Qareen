import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

const PLAN_TYPES = ["daily", "weekly", "monthly", "custom"]

function defaultCadence(planType: string): number {
  if (planType === "weekly") return 7
  if (planType === "monthly") return 30
  return 1
}

function cadenceFrom(scopeJson: string, planType: string): number {
  try {
    const parsed = JSON.parse(scopeJson)
    if (!Array.isArray(parsed) && typeof parsed === "object" && parsed !== null) {
      const n = Number((parsed as { cadenceDays?: unknown }).cadenceDays)
      if (Number.isFinite(n) && n >= 1 && n <= 365) return Math.round(n)
    }
  } catch {
    /* legacy array scope: daily cadence */
  }
  return defaultCadence(planType)
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const plans = await db.hifzPlan.findMany({
      where: { userId: user.id },
      include: { passages: { select: { id: true, status: true, dueDate: true } } },
      orderBy: { createdAt: "desc" },
    })
    return ok({
      plans: plans.map((p) => ({ ...p, cadenceDays: cadenceFrom(p.scopeJson, p.planType) })),
    })
  } catch (err) {
    return handleError(err)
  }
}

/** Create a plan AND its passages, paced by the chosen daily/weekly/monthly rhythm. */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{
      name: string
      planType: string
      targetAyatPerDay: number
      cadenceDays?: number
      surahId: number
      fromAyah: number
      toAyah: number
    }>(req)
    const surahId = Number(body.surahId)
    const surah = await db.surah.findUnique({ where: { id: surahId } })
    if (!surah) return fail("Choose a valid surah")
    const from = Math.max(1, Number(body.fromAyah) || 1)
    const to = Math.min(surah.ayahCount, Number(body.toAyah) || surah.ayahCount)
    if (from > to) return fail("The range must go from a smaller to a larger ayah")
    const target = Math.max(1, Math.min(30, Number(body.targetAyatPerDay) || 5))
    const planType = PLAN_TYPES.includes(body.planType) ? body.planType : "daily"
    const cadenceDays = planType === "custom"
      ? Math.max(1, Math.min(365, Math.round(Number(body.cadenceDays) || 7)))
      : defaultCadence(planType)
    const name = (body.name || `${surah.nameEnglish} ${from}-${to}`).slice(0, 80)

    const plan = await db.hifzPlan.create({
      data: {
        userId: user.id,
        name,
        planType,
        targetAyatPerDay: target,
        scopeJson: JSON.stringify({ range: { surahId, fromAyah: from, toAyah: to }, cadenceDays, oneAyahPerSession: true }),
      },
    })

    // One passage = one ayah = one session. `target` ayat become `target`
    // separate sessions due together on the same day; the next block is due
    // `cadenceDays` later. Example: 5 ayat/day => 5 one-ayah sessions today.
    const ayat: number[] = []
    for (let a = from; a <= to; a += 1) ayat.push(a)
    await db.hifzPassage.createMany({
      data: ayat.map((a, i) => ({
        userId: user.id,
        planId: plan.id,
        surahId,
        fromAyah: a,
        toAyah: a,
        status: "NEW",
        dueDate: new Date(Date.now() + Math.floor(i / target) * cadenceDays * 24 * 3600 * 1000),
      })),
      skipDuplicates: true,
    })
    return ok({ plan: { ...plan, cadenceDays }, passagesCreated: ayat.length })
  } catch (err) {
    return handleError(err)
  }
}

/** Delete a plan and its passages (review logs cascade with the passages). */
export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { id } = await readJson<{ id: string }>(req)
    const owned = await db.hifzPlan.findMany({ where: { id, userId: user.id }, select: { id: true } })
    const ids = owned.map((p) => p.id)
    if (ids.length) {
      await db.$transaction([
        db.hifzPassage.deleteMany({ where: { userId: user.id, planId: { in: ids } } }),
        db.hifzPlan.deleteMany({ where: { id: { in: ids }, userId: user.id } }),
      ])
    }
    return ok({ removed: ids.length > 0 })
  } catch (err) {
    return handleError(err)
  }
}
