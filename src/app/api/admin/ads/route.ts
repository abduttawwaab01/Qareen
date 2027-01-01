import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"
import { isSafeAdMediaUrl, resolveAdMedia } from "@/lib/ad-media"

const PLACEMENTS = ["FEED", "DASHBOARD", "LEADERBOARD"]
const STATUSES = ["DRAFT", "ACTIVE", "PAUSED"]

function clean(v: unknown, max: number): string {
  return String(v ?? "").trim().replace(/[<>]/g, "").slice(0, max)
}

function parseOptionalDate(value: unknown, field: string): { ok: true; date: Date | null } | { ok: false; error: string } {
  if (value === null || value === undefined || value === "") return { ok: true, date: null }
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return { ok: false, error: `${field} is not a valid date` }
  return { ok: true, date }
}

/** Admins (including super admins) create/manage campaigns. */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const campaigns = await db.adCampaign.findMany({ orderBy: [{ priority: "desc" }, { createdAt: "desc" }], take: 100 })
    return ok({ campaigns })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireUser(req, "ADMIN")
    if (!(await getSettings()).features.adsEnabled && actor.role !== "ADMIN" && !actor.isSuperAdmin) return fail("Ads are disabled", 403)
    const b = await readJson<Record<string, unknown>>(req)
    const title = clean(b.title, 120)
    if (!title) return fail("Campaign title is required")
    const placement = String(b.placement ?? "FEED")
    const status = String(b.status ?? "DRAFT")
    if (!PLACEMENTS.includes(placement)) return fail("Unknown placement")
    if (!STATUSES.includes(status)) return fail("Unknown status")
    const targetUrl = clean(b.targetUrl, 1000)
    if (targetUrl && !/^https?:\/\//i.test(targetUrl)) return fail("Target URL must start with http(s)")
    const starts = parseOptionalDate(b.startsAt, "Start date")
    if (!starts.ok) return fail(starts.error)
    const ends = parseOptionalDate(b.endsAt, "End date")
    if (!ends.ok) return fail(ends.error)
    if (starts.date && ends.date && ends.date.getTime() <= starts.date.getTime()) return fail("End date must be after the start date")

    const mediaUrl = clean(b.mediaUrl ?? b.imageUrl, 1000) || null
    if (mediaUrl && !isSafeAdMediaUrl(mediaUrl)) return fail("Media link must be an http(s) URL or a site path")
    const mediaTypeRaw = String(b.mediaType ?? "")
    const mediaType = mediaTypeRaw === "video" || mediaTypeRaw === "image" ? mediaTypeRaw : null
    const resolved = resolveAdMedia({ mediaUrl, mediaType })
    const imageUrl = resolved.url && resolved.kind === "image" ? resolved.url : null

    const campaign = await db.adCampaign.create({
      data: {
        title,
        sponsorName: clean(b.sponsorName, 120) || null,
        body: clean(b.body, 500) || null,
        imageUrl,
        mediaUrl: resolved.url,
        mediaType,
        targetUrl: targetUrl || null,
        placement,
        status,
        priority: Math.max(0, Math.min(100, Number(b.priority) || 0)),
        startsAt: starts.date,
        endsAt: ends.date,
        createdById: actor.id,
      },
    })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "ad.create", entity: "AdCampaign", entityId: campaign.id, metaJson: JSON.stringify({ title, placement, status }) } })
    return ok({ campaign })
  } catch (err) {
    return handleError(err)
  }
}

/**
 * Full campaign update. Only fields present in the request are changed, so the
 * older `{ id, status }` pause/activate calls keep working while the Control
 * Center editor can update every campaign field.
 */
export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireUser(req, "ADMIN")
    const b = await readJson<Record<string, unknown>>(req)
    const id = typeof b.id === "string" ? b.id : ""
    if (!id) return fail("Missing campaign id")
    const existing = await db.adCampaign.findUnique({ where: { id } })
    if (!existing) return fail("Campaign not found", 404)

    const data: {
      title?: string; sponsorName?: string | null; body?: string | null; imageUrl?: string | null; mediaUrl?: string | null; mediaType?: string | null; targetUrl?: string | null
      placement?: string; status?: string; priority?: number; startsAt?: Date | null; endsAt?: Date | null
    } = {}
    const changed: string[] = []
    const has = (key: string) => Object.prototype.hasOwnProperty.call(b, key)

    if (has("title")) {
      const title = clean(b.title, 120)
      if (!title) return fail("Campaign title is required")
      data.title = title; changed.push("title")
    }
    if (has("sponsorName")) { data.sponsorName = clean(b.sponsorName, 120) || null; changed.push("sponsorName") }
    if (has("body")) { data.body = clean(b.body, 500) || null; changed.push("body") }
    if (has("imageUrl") || has("mediaUrl") || has("mediaType")) {
      const rawUrl = has("mediaUrl") ? b.mediaUrl : has("imageUrl") ? b.imageUrl : (existing.mediaUrl || existing.imageUrl || "")
      const mediaUrl = clean(rawUrl, 1000) || null
      if (mediaUrl && !isSafeAdMediaUrl(mediaUrl)) return fail("Media link must be an http(s) URL or a site path")
      const rawType = has("mediaType") ? String(b.mediaType ?? "") : (existing.mediaType ?? "")
      const mediaType = rawType === "video" || rawType === "image" ? rawType : null
      const resolved = resolveAdMedia({ mediaUrl, mediaType })
      data.mediaUrl = resolved.url
      data.mediaType = mediaType
      data.imageUrl = resolved.url && resolved.kind === "image" ? resolved.url : null
      changed.push("mediaUrl")
    }
    if (has("targetUrl")) {
      const targetUrl = clean(b.targetUrl, 1000)
      if (targetUrl && !/^https?:\/\//i.test(targetUrl)) return fail("Target URL must start with http(s)")
      data.targetUrl = targetUrl || null; changed.push("targetUrl")
    }
    if (has("placement")) {
      const placement = String(b.placement ?? "")
      if (!PLACEMENTS.includes(placement)) return fail("Unknown placement")
      data.placement = placement; changed.push("placement")
    }
    if (has("status")) {
      const status = String(b.status ?? "")
      if (!STATUSES.includes(status)) return fail("Unknown status")
      data.status = status; changed.push("status")
    }
    if (has("priority")) {
      const n = Number(b.priority)
      data.priority = Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0)); changed.push("priority")
    }
    if (has("startsAt")) {
      const parsed = parseOptionalDate(b.startsAt, "Start date")
      if (!parsed.ok) return fail(parsed.error)
      data.startsAt = parsed.date; changed.push("startsAt")
    }
    if (has("endsAt")) {
      const parsed = parseOptionalDate(b.endsAt, "End date")
      if (!parsed.ok) return fail(parsed.error)
      data.endsAt = parsed.date; changed.push("endsAt")
    }
    if (!changed.length) return fail("No campaign fields to update")
    const starts = data.startsAt !== undefined ? data.startsAt : existing.startsAt
    const ends = data.endsAt !== undefined ? data.endsAt : existing.endsAt
    if (starts && ends && ends.getTime() <= starts.getTime()) return fail("End date must be after the start date")

    const campaign = await db.adCampaign.update({ where: { id }, data })
    await db.auditLog.create({
      data: {
        actorId: actor.id, actorEmail: actor.email, action: "ad.update", entity: "AdCampaign", entityId: campaign.id,
        metaJson: JSON.stringify({ changed, status: campaign.status, priority: campaign.priority, placement: campaign.placement }),
      },
    })
    return ok({ campaign })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await requireUser(req, "ADMIN")
    const id = new URL(req.url).searchParams.get("id") ?? ""
    if (!id) return fail("Missing campaign id")
    const existing = await db.adCampaign.findUnique({ where: { id } })
    if (!existing) return fail("Campaign not found", 404)
    await db.adCampaign.delete({ where: { id } })
    await db.auditLog.create({
      data: {
        actorId: actor.id, actorEmail: actor.email, action: "ad.delete", entity: "AdCampaign", entityId: id,
        metaJson: JSON.stringify({ title: existing.title, placement: existing.placement, status: existing.status }),
      },
    })
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
