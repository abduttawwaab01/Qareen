import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { fail, handleError } from "@/lib/server-utils"
import { readMediaResponse } from "@/lib/media"

/** Public stream for super-admin uploaded reciter audio (like external Quran CDNs). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ reciterId: string; trackId: string }> }) {
  try {
    const { reciterId, trackId } = await ctx.params
    const track = await db.customRecitation.findFirst({
      where: { id: trackId, reciterId, reciter: { isActive: true } },
      select: { storagePath: true, mimeType: true },
    })
    if (!track?.storagePath) return fail("Audio not found", 404)
    const res = await readMediaResponse(track.storagePath, track.mimeType || "audio/mpeg", req, "public, max-age=3600")
    if (!res) return fail("Audio unavailable", 404)
    return res
  } catch (err) {
    return handleError(err)
  }
}
