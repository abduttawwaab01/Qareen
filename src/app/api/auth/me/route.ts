import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { getSessionUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"
import { prefsToJson } from "@/lib/serialize"

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    if (!user) return ok({ user: null, prefs: null })
    const prefs = await db.userPreference.findUnique({ where: { userId: user.id } })
    return ok({ user, prefs: prefs ? prefsToJson(prefs) : null })
  } catch (err) {
    return handleError(err)
  }
}
