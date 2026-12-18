import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const bookmarks = await db.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    })
    return ok({ bookmarks })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { surahId, ayahNumber } = await readJson<{ surahId: number; ayahNumber: number }>(req)
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114 || !Number.isInteger(ayahNumber) || ayahNumber < 1) {
      return fail("Invalid surah/ayah")
    }
    const existing = await db.bookmark.findUnique({
      where: { userId_surahId_ayahNumber: { userId: user.id, surahId, ayahNumber } },
    })
    if (existing) {
      await db.bookmark.delete({ where: { id: existing.id } })
      return ok({ bookmarked: false })
    }
    await db.bookmark.create({ data: { userId: user.id, surahId, ayahNumber } })
    return ok({ bookmarked: true })
  } catch (err) {
    return handleError(err)
  }
}
