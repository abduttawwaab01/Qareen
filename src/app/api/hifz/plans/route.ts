import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const plans = await db.hifzPlan.findMany({
      where: { userId: user.id },
      include: { passages: { select: { id: true, status: true, dueDate: true } } },
      orderBy: { createdAt: "desc" },
    })
    return ok({ plans })
  } catch (err) {
    return handleError(err)
  }
}

/** Create a plan AND its passages (split into daily-chunk passages). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<{
      name: string
      planType: "daily" | "weekly" | "custom"
      targetAyatPerDay: number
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
    const planType = ["daily", "weekly", "custom"].includes(body.planType) ? body.planType : "daily"
    const name = (body.name || `${surah.nameEnglish} ${from}-${to}`).slice(0, 80)

    const plan = await db.hifzPlan.create({
      data: {
        userId: user.id,
        name,
        planType,
        targetAyatPerDay: target,
        scopeJson: JSON.stringify([{ surahId, fromAyah: from, toAyah: to }]),
      },
    })

    // split range into passages of `target` ayat each
    const ranges: { surahId: number; fromAyah: number; toAyah: number }[] = []
    for (let a = from; a <= to; a += target) {
      ranges.push({ surahId, fromAyah: a, toAyah: Math.min(to, a + target - 1) })
    }
    await db.hifzPassage.createMany({
      data: ranges.map((r, i) => ({
        userId: user.id,
        planId: plan.id,
        surahId: r.surahId,
        fromAyah: r.fromAyah,
        toAyah: r.toAyah,
        status: i === 0 ? "NEW" : "NEW",
        dueDate: new Date(Date.now() + i * 24 * 3600 * 1000), // paced across days
      })),
    })
    return ok({ plan, passagesCreated: ranges.length })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { id } = await readJson<{ id: string }>(req)
    await db.hifzPlan.updateMany({ where: { id, userId: user.id }, data: { isActive: false } })
    return ok({ archived: true })
  } catch (err) {
    return handleError(err)
  }
}
