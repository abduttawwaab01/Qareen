import { readFileSync } from "fs"
import { join } from "path"
import { handleError, ok } from "@/lib/server-utils"

type AnyReciter = Record<string, unknown>

let cache: { reciters: AnyReciter[]; replaced: Record<string, string> } | null = null

function loadCatalog() {
  if (cache) return cache
  const file = join(process.cwd(), "public", "app", "data", "reciters.json")
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
  const lists: AnyReciter[][] = [
    (raw.everyayah as AnyReciter[]) || [],
    (raw.qurancentral as AnyReciter[]) || [],
    (raw.mp3quran as AnyReciter[]) || [],
    (raw.featured as AnyReciter[]) || [],
  ]
  const seen = new Set<string>()
  const reciters: AnyReciter[] = []
  for (const list of lists) {
    for (const r of list) {
      const id = String(r.id || "")
      if (!id || seen.has(id)) continue
      seen.add(id)
      reciters.push({
        id,
        name: String(r.name || id),
        source: String(r.source || "unknown"),
        style: String(r.style || "Murattal"),
        riwayah: String(r.riwayah || "Hafs"),
        language: String(r.language || "ar"),
        level: String(r.level || "surah"),
        urlTemplate: typeof r.urlTemplate === "string" ? r.urlTemplate : null,
        folder: typeof r.folder === "string" ? r.folder : null,
        slug: typeof r.slug === "string" ? r.slug : null,
        surahCount: typeof r.surahCount === "number" ? r.surahCount : null,
        surahList: Array.isArray(r.surahList) ? r.surahList : null,
        items: Array.isArray(r.items) ? r.items : null,
        country: typeof r.country === "string" ? r.country : null,
        mushaf: typeof r.mushaf === "string" ? r.mushaf : null,
        bitrate: typeof r.bitrate === "string" ? r.bitrate : null,
        verified: r.verified === true,
        attribution: String(
          r.source === "everyayah"
            ? "Audio: everyayah.com (streamed). Attribution preserved."
            : r.source === "qurancentral"
              ? "Audio: QuranCentral.com (streamed). Attribution preserved."
              : r.source === "mp3quran"
                ? "Audio: mp3quran.net (streamed). Attribution preserved."
                : "Audio: public Quran audio library (streamed). Attribution preserved."
        ),
      })
    }
  }
  const replaced = (raw.replaced && typeof raw.replaced === "object" ? (raw.replaced as Record<string, string>) : {})
  cache = { reciters, replaced }
  return cache
}

export async function GET() {
  try {
    const { reciters, replaced } = loadCatalog()
    return ok({
      reciters,
      replaced,
      total: reciters.length,
      sourceNotice:
        "Recitation audio is streamed from everyayah.com, QuranCentral.com, and mp3quran.net. Attribution is preserved per reciter. Ayah-level playback is available for EveryAyah reciters; QuranCentral/MP3Quran sources are full-surah audio (no ayah-sync highlighting).",
    })
  } catch (err) {
    return handleError(err)
  }
}
