import { NextRequest } from "next/server"
import { requireAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { DEFAULT_SETTINGS, getSettings, sanitizeSettings, saveSettings } from "@/lib/settings"
import { db } from "@/lib/db"

/** App-wide control surface: only the super admin can change these. */
export async function GET(req: NextRequest) {
  try {
    const actor = await requireAdmin(req)
    const row = await db.appSetting.findUnique({ where: { key: "main" } })
    return ok({ settings: sanitizeSettings(row ? JSON.parse(row.valueJson || "{}") : {}, { superAdmin: actor.isSuperAdmin }), defaults: DEFAULT_SETTINGS })
  } catch (err) {
    return handleError(err)
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireAdmin(req)
    const body = await readJson<{ settings?: unknown }>(req)
    if (!body.settings) return fail("Missing settings")
    const saved = await saveSettings(body.settings, actor.id, { superAdmin: actor.isSuperAdmin })
    await db.auditLog.create({
      data: { actorId: actor.id, actorEmail: actor.email, action: "settings.update", entity: "AppSetting", entityId: "main", metaJson: JSON.stringify(saved) },
    })
    return ok({ settings: saved })
  } catch (err) {
    return handleError(err)
  }
}
