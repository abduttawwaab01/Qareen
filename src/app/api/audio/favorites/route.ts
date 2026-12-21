import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { getSessionUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

/** Signed-in reciter favorites (guests get an empty list, no error). */
export async function GET(req: NextRequest) {
  try {
    const me = await getSessionUser(req)
    const rows = me ? await db.favoriteReciter.findMany({ where: { userId: me.id }, select: { reciterId: true }, orderBy: { addedAt: "desc" } }) : []
    return ok({ favorites: rows.map((r) => r.reciterId) })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getSessionUser(req)
    if (!me) return fail("Sign in to save favourite reciters", 401)
    const body = await readJson<{ reciterId?: string; favorite?: boolean }>(req)
    const reciterId = String(body.reciterId ?? "").trim()
    if (!reciterId || reciterId.length > 200) return fail("Invalid reciter")
    if (body.favorite === false) {
      await db.favoriteReciter.deleteMany({ where: { userId: me.id, reciterId } })
    } else {
      await db.favoriteReciter.upsert({ where: { userId_reciterId: { userId: me.id, reciterId } }, create: { userId: me.id, reciterId }, update: {} })
    }
    return ok({ reciterId, favorite: body.favorite !== false })
  } catch (err) {
    return handleError(err)
  }
}
