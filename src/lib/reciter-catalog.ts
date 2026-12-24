// Reciter catalog: bundled verified sources + super-admin custom reciters.
// Cached in-process; invalidated whenever the super admin adds/edits a custom
// reciter or recitation.

import { readFileSync } from "fs"
import { join } from "path"
import { db } from "@/lib/db"

export type AnyReciter = Record<string, unknown>

let cache: { reciters: AnyReciter[]; replaced: Record<string, string> } | null = null

export function clearReciterCatalogCache() {
  cache = null
}

function loadBaseCatalog() {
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

/** Bundled catalog + active super-admin custom reciters. */
export async function loadReciterCatalog() {
  const { reciters, replaced } = loadBaseCatalog()
  let customs: AnyReciter[] = []
  try {
    const rows = await db.customReciter.findMany({
      where: { isActive: true },
      include: { recitations: { orderBy: [{ sortIndex: "asc" }, { createdAt: "asc" }] } },
      orderBy: [{ createdAt: "asc" }],
    })
    customs = rows.map((r) => {
      const tracks = r.recitations.map((t) => ({
        id: t.id,
        title: t.title,
        surahId: t.surahId,
        ayahNumber: t.ayahNumber,
        url: t.storagePath ? `/api/reciters/${r.id}/audio/${t.id}` : t.audioUrl,
        mimeType: t.mimeType,
        durationSec: t.durationSec,
        sourceUrl: t.sourceUrl,
      }))
      const surahList = Array.from(new Set(tracks.map((t) => t.surahId).filter((v): v is number => typeof v === "number")))
      return {
        id: `custom:${r.id}`,
        name: r.name,
        source: r.source,
        style: r.style,
        riwayah: r.riwayah,
        language: "ar",
        level: r.level,
        urlTemplate: r.urlTemplate,
        folder: null,
        slug: r.id,
        surahCount: surahList.length || null,
        surahList: surahList.length ? surahList : null,
        items: tracks.map((t) => ({ surah: t.surahId, ayah: t.ayahNumber, title: t.title, url: t.url, duration: t.durationSec })),
        tracks,
        country: r.country,
        mushaf: null,
        bitrate: null,
        verified: false,
        custom: true,
        attribution: r.attribution || (r.source === "podcast" ? "Podcast recitation added by Qareen admin." : "Recitation added by Qareen admin."),
      }
    })
  } catch (err) {
    console.warn("[reciter-catalog] custom reciters unavailable", err)
  }
  return { reciters: [...reciters, ...customs], replaced, customCount: customs.length }
}
