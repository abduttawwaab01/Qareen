import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { getSettings } from "@/lib/settings"

const PLACEMENTS = ["FEED", "DASHBOARD", "LEADERBOARD"]
const STATUSES = ["DRAFT", "ACTIVE", "PAUSED"]

function clean(v: unknown, max: number): string {
  return String(v ?? "").trim().replace(/[<>]/g, "").slice(0, max)
}

/** Super admin creates/manages campaigns; admins can view. */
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
    if (!(await getSettings()).features.adsEnabled && actor.role !== "ADMIN") return fail("Ads are disabled", 403)
    const b = await readJson<Record<string, unknown>>(req)
    const title = clean(b.title, 120)
    if (!title) return fail("Campaign title is required")
    const placement = String(b.placement ?? "FEED")
    const status = String(b.status ?? "DRAFT")
    if (!PLACEMENTS.includes(placement)) return fail("Unknown placement")
    if (!STATUSES.includes(status)) return fail("Unknown status")
    const targetUrl = clean(b.targetUrl, 1000)
    if (targetUrl && !/^https?:\/\//i.test(targetUrl)) return fail("Target URL must start with http(s)")

    const campaign = await db.adCampaign.create({
      data: {
        title,
        sponsorName: clean(b.sponsorName, 120) || null,
        body: clean(b.body, 500) || null,
        imageUrl: clean(b.imageUrl, 1000) || null,
        targetUrl: targetUrl || null,
        placement,
        status,
        priority: Math.max(0, Math.min(100, Number(b.priority) || 0)),
        startsAt: b.startsAt ? new Date(String(b.startsAt)) : null,
        endsAt: b.endsAt ? new Date(String(b.endsAt)) : null,
        createdById: actor.id,
      },
    })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "ad.create", entity: "AdCampaign", entityId: campaign.id, metaJson: JSON.stringify({ title, placement, status }) } })
    return ok({ campaign })
  } catch (err) {
    return handleError(err)
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireUser(req, "ADMIN")
    const b = await readJson<{ id?: string; status?: string; priority?: number }>(req)
    if (!b.id) return fail("Missing campaign id")
    if (b.status && !STATUSES.includes(b.status)) return fail("Unknown status")
    const campaign = await db.adCampaign.update({
      where: { id: b.id },
      data: { status: b.status, priority: b.priority === undefined ? undefined : Math.max(0, Math.min(100, b.priority)) },
    })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "ad.update", entity: "AdCampaign", entityId: campaign.id, metaJson: JSON.stringify({ status: b.status, priority: b.priority }) } })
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
    await db.adCampaign.delete({ where: { id } })
    await db.auditLog.create({ data: { actorId: actor.id, actorEmail: actor.email, action: "ad.delete", entity: "AdCampaign", entityId: id } })
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
