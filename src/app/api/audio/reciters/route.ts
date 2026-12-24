import { handleError, ok } from "@/lib/server-utils"
import { loadReciterCatalog } from "@/lib/reciter-catalog"

export async function GET() {
  try {
    const { reciters, replaced, customCount } = await loadReciterCatalog()
    return ok({
      reciters,
      replaced,
      total: reciters.length,
      customCount,
      sourceNotice:
        "Recitation audio is streamed from everyayah.com, QuranCentral.com, mp3quran.net, and reciters added by the Qareen super admin. Attribution is preserved per reciter. Ayah-level playback is available for EveryAyah reciters; QuranCentral/MP3Quran sources are full-surah audio (no ayah-sync highlighting).",
    })
  } catch (err) {
    return handleError(err)
  }
}
