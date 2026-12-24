import { NextRequest } from "next/server"
import { requireSuperAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { db } from "@/lib/db"
import { clearReciterCatalogCache } from "@/lib/reciter-catalog"
import { removeMediaFile } from "@/lib/media"
import { safeHttpUrl } from "@/lib/audio-links"

const cleanText = (v: unknown, max = 200) => typeof v === "string" ? v.replace(/[<>]/g, "").trim().slice(0, max) : undefined

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireSuperAdmin(req)
    const { id } = await ctx.params
    const existing = await db.customReciter.findUnique({ where: { id } })
    if (!existing) return fail("Reciter not found", 404)
    const body = await readJson<Record<string, unknown>>(req)
    const data: Record<string, unknown> = {}
    for (const key of ["name", "nameArabic", "style", "riwayah", "country", "attribution", "source", "level"] as const) {
      if (key in body) data[key] = cleanText(body[key], key === "attribution" ? 300 : 140) ?? null
    }
    if ("isActive" in body) data.isActive = body.isActive === true
    if ("sourceUrl" in body) data.sourceUrl = safeHttpUrl(body.sourceUrl)
    if ("urlTemplate" in body) {
      if (body.urlTemplate && typeof body.urlTemplate === "string" && /SSS/.test(body.urlTemplate) && safeHttpUrl(body.urlTemplate.replace(/SSS/g, "001").replace(/AAA/g, "001"))) {
        data.urlTemplate = cleanText(body.urlTemplate, 1000)
      } else data.urlTemplate = null
    }
    const updated = await db.customReciter.update({ where: { id }, data })
    clearReciterCatalogCache()
    await db.auditLog.create({
      data: { actorId: actor.id, actorEmail: actor.email, action: "reciter.update", entity: "CustomReciter", entityId: id, metaJson: JSON.stringify(data) },
    })
    return ok({ reciter: updated })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireSuperAdmin(req)
    const { id } = await ctx.params
    const existing = await db.customReciter.findUnique({ where: { id }, include: { recitations: true } })
    if (!existing) return fail("Reciter not found", 404)
    await db.customReciter.delete({ where: { id } })
    await Promise.all(existing.recitations.map((t) => t.storagePath ? removeMediaFile(t.storagePath) : Promise.resolve()))
    clearReciterCatalogCache()
    await db.auditLog.create({
      data: { actorId: actor.id, actorEmail: actor.email, action: "reciter.delete", entity: "CustomReciter", entityId: id, metaJson: JSON.stringify({ name: existing.name }) },
    })
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
