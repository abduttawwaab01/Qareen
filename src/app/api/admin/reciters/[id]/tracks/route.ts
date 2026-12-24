import { NextRequest } from "next/server"
import { requireSuperAdmin } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"
import { db } from "@/lib/db"
import { clearReciterCatalogCache } from "@/lib/reciter-catalog"
import { isDirectAudioUrl, safeHttpUrl } from "@/lib/audio-links"
import { mediaKindFor, saveMediaFile, removeMediaFile } from "@/lib/media"

const MAX_UPLOAD = 20 * 1024 * 1024

/** Add a recitation (direct audio link or uploaded audio file) to a reciter. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin(req)
    const { id } = await ctx.params
    const reciter = await db.customReciter.findUnique({ where: { id } })
    if (!reciter) return fail("Reciter not found", 404)

    const form = await req.formData()
    const titleRaw = typeof form.get("title") === "string" ? (form.get("title") as string).replace(/[<>]/g, "").trim().slice(0, 200) : ""
    const surahRaw = Number(form.get("surahId"))
    const ayahRaw = Number(form.get("ayahNumber"))
    const surahId = Number.isInteger(surahRaw) && surahRaw >= 1 && surahRaw <= 114 ? surahRaw : null
    const ayahNumber = Number.isInteger(ayahRaw) && ayahRaw >= 1 && ayahRaw <= 300 ? ayahRaw : null
    const audioUrl = safeHttpUrl(form.get("audioUrl"))
    if (form.get("audioUrl") && !audioUrl) return fail("Invalid audio link")
    if (audioUrl && !isDirectAudioUrl(audioUrl)) return fail("Use a direct audio link (.mp3, .m4a, .ogg, .wav, .opus)")

    let storagePath: string | null = null
    let mimeType: string | null = null
    const file = form.get("audioFile")
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_UPLOAD) return fail("Audio upload too large (max 20 MB)")
      mimeType = file.type || "audio/mpeg"
      if (mediaKindFor(mimeType) !== "audio") return fail("Upload an audio file")
      storagePath = await saveMediaFile(Buffer.from(await file.arrayBuffer()), mimeType)
    }
    if (!audioUrl && !storagePath) return fail("Provide a direct audio link or upload an audio file")

    try {
      const count = await db.customRecitation.count({ where: { reciterId: id } })
      const created = await db.customRecitation.create({
        data: {
          reciterId: id,
          title: titleRaw || `${reciter.name} · recitation ${count + 1}`,
          surahId,
          ayahNumber,
          audioUrl,
          storagePath,
          mimeType,
          sourceUrl: safeHttpUrl(form.get("sourceUrl")),
          sortIndex: count,
        },
      })
      clearReciterCatalogCache()
      return ok({ track: created })
    } catch (err) {
      if (storagePath) await removeMediaFile(storagePath)
      throw err
    }
  } catch (err) {
    return handleError(err)
  }
}

/** Delete one recitation from a custom reciter. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin(req)
    const { id } = await ctx.params
    const trackId = req.nextUrl.searchParams.get("trackId")
    if (!trackId) return fail("trackId is required")
    const track = await db.customRecitation.findFirst({ where: { id: trackId, reciterId: id } })
    if (!track) return fail("Recitation not found", 404)
    await db.customRecitation.delete({ where: { id: trackId } })
    if (track.storagePath) await removeMediaFile(track.storagePath)
    clearReciterCatalogCache()
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
