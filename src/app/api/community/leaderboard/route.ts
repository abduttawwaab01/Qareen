import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

/**
 * Community leaderboard — where memorizers meet.
 * Ranks active accounts by synced XP (mirrors the in-app gamification), with
 * streak and memorization coverage as secondary stats. Personal identifiers
 * beyond name/role are never exposed.
 */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req)
    const url = new URL(req.url)
    const window = url.searchParams.get("window") === "all" ? "all" : "synced"

    const users = await db.user.findMany({
      where: { status: "ACTIVE", xp: { gt: 0 } },
      orderBy: [{ xp: "desc" }, { streak: "desc" }],
      take: 50,
      select: {
        id: true, name: true, role: true, xp: true, streak: true, lastSyncAt: true,
        hifzPassages: { select: { status: true, surahId: true, fromAyah: true, toAyah: true } },
      },
    })

    const board = users.map((u, i) => {
      const covered = u.hifzPassages.reduce((s, p) => s + (p.toAyah - p.fromAyah + 1), 0)
      const stable = u.hifzPassages.filter((p) => p.status === "STABLE").length
      return {
        rank: i + 1,
        id: u.id,
        name: u.name || "Anonymous learner",
        role: u.role,
        xp: u.xp,
        streak: u.streak,
        ayatCovered: covered,
        stablePassages: stable,
        lastSyncAt: u.lastSyncAt,
      }
    })

    void window
    return ok({ board })
  } catch (err) {
    return handleError(err)
  }
}
