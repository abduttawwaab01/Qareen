import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { getSettings } from "@/lib/settings"
import { handleError, ok } from "@/lib/server-utils"

/** Active, admin-managed sponsored placements for signed-in members. */
export async function GET(req: NextRequest) {
  try {
    const settings = await getSettings()
    if (!settings.features.adsEnabled) return ok({ ads: [] })
    const placement = new URL(req.url).searchParams.get("placement") ?? "FEED"
    const now = new Date()
    const ads = await db.adCampaign.findMany({
      where: {
        status: "ACTIVE",
        placement,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: { id: true, title: true, sponsorName: true, body: true, imageUrl: true, mediaUrl: true, mediaType: true, targetUrl: true, placement: true },
    })
    return ok({ ads })
  } catch (err) {
    return handleError(err)
  }
}
