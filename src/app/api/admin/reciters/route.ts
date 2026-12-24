import { NextRequest } from "next/server"
import { requireSuperAdmin } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { db } from "@/lib/db"
import { externalGet } from "@/lib/external-fetch"
import { isDirectAudioUrl, isPodcastFeedUrl, parsePodcastFeed, safeHttpUrl } from "@/lib/audio-links"
import { clearReciterCatalogCache } from "@/lib/reciter-catalog"
import { mediaKindFor, saveMediaFile, removeMediaFile } from "@/lib/media"

const MAX_UPLOAD = 20 * 1024 * 1024

type IncomingTrack = {
  title?: string
  surahId?: number | null
  ayahNumber?: number | null
  audioUrl?: string | null
  sourceUrl?: string | null
  episodeGuid?: string | null
  durationSec?: number | null
}

function cleanText(v: unknown, max = 200): string | null {
  if (typeof v !== "string") return null
  const s = v.replace(/[<>]/g, "").trim().slice(0, max)
  return s || null
}

function cleanNumber(v: unknown, min: number, max: number): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n >= min && n <= max ? n : null
}

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdmin(req)
    const rows = await db.customReciter.findMany({
      orderBy: [{ createdAt: "desc" }],
      include: { recitations: { orderBy: [{ sortIndex: "asc" }, { createdAt: "asc" }] } },
    })
    return ok({ reciters: rows })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSuperAdmin(req)
    const contentType = req.headers.get("content-type") || ""

    // Preview a podcast RSS feed before importing episodes.
    let jsonBody: Record<string, unknown> | null = null
    if (contentType.includes("application/json")) {
      jsonBody = await readJson<Record<string, unknown>>(req)
      if (jsonBody.action === "preview-feed") {
        const url = safeHttpUrl(jsonBody.url)
        if (!url) return fail("Enter a valid public https podcast/RSS feed URL")
        const xml = await externalGet(url, 15_000)
        if (!xml || !/<(rss|feed|channel)[\s>]/i.test(xml)) {
          return fail("Could not read a podcast RSS feed at that link. Paste the direct .xml/.rss feed URL.")
        }
        const parsed = parsePodcastFeed(xml)
        if (!parsed.episodes.length) return fail("No playable audio enclosures found in that feed")
        return ok({ title: parsed.title, feedUrl: url, episodes: parsed.episodes })
      }
    }

    let name: string | null = null
    let nameArabic: string | null = null
    let style = "Murattal"
    let riwayah = "Hafs"
    let country: string | null = null
    let source = "custom"
    let level = "track"
    let urlTemplate: string | null = null
    let attribution: string | null = null
    let sourceUrl: string | null = null
    let recitations: IncomingTrack[] = []
    let uploaded: { storagePath: string; mimeType: string } | null = null
    let uploadTitle: string | null = null

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData()
      name = cleanText(form.get("name"), 140)
      nameArabic = cleanText(form.get("nameArabic"), 140)
      style = cleanText(form.get("style"), 60) || style
      riwayah = cleanText(form.get("riwayah"), 60) || riwayah
      country = cleanText(form.get("country"), 80)
      attribution = cleanText(form.get("attribution"), 300)
      sourceUrl = safeHttpUrl(form.get("sourceUrl"))
      level = cleanText(form.get("level"), 20) || level
      uploadTitle = cleanText(form.get("trackTitle"), 200)
      const tpl = cleanText(form.get("urlTemplate"), 1000)
      if (tpl && /SSS/.test(tpl)) urlTemplate = safeHttpUrl(tpl.replace(/SSS/g, "001").replace(/AAA/g, "001"))
      const file = form.get("audioFile")
      if (file instanceof File && file.size > 0) {
        if (file.size > MAX_UPLOAD) return fail("Audio upload too large (max 20 MB)")
        const mime = file.type || "audio/mpeg"
        if (mediaKindFor(mime) !== "audio") return fail("Upload an audio file (mp3, m4a, ogg, wav, opus)")
        const buf = Buffer.from(await file.arrayBuffer())
        const storagePath = await saveMediaFile(buf, mime)
        uploaded = { storagePath, mimeType: mime }
      }
      const audioUrl = safeHttpUrl(form.get("audioUrl"))
      if (audioUrl && !isDirectAudioUrl(audioUrl)) return fail("Use a direct audio link (.mp3, .m4a, .ogg, .wav, .opus) or a podcast RSS feed")
      if (audioUrl || uploaded) {
        recitations = [{
          title: uploadTitle || name || "Recitation",
          audioUrl,
          sourceUrl,
        }]
      }
    } else if (jsonBody) {
      const body = jsonBody as {
        name?: string
        nameArabic?: string
        style?: string
        riwayah?: string
        country?: string
        source?: string
        level?: string
        urlTemplate?: string
        attribution?: string
        sourceUrl?: string
        recitations?: IncomingTrack[]
      }
      name = cleanText(body.name, 140)
      nameArabic = cleanText(body.nameArabic, 140)
      style = cleanText(body.style, 60) || style
      riwayah = cleanText(body.riwayah, 60) || riwayah
      country = cleanText(body.country, 80)
      source = body.source === "podcast" ? "podcast" : "custom"
      level = ["ayah", "surah", "track"].includes(body.level ?? "") ? body.level! : "track"
      attribution = cleanText(body.attribution, 300)
      sourceUrl = safeHttpUrl(body.sourceUrl)
      if (body.urlTemplate) {
        if (!/SSS/.test(body.urlTemplate)) return fail("URL template must include SSS (surah number), and optionally AAA (ayah number)")
        const probe = safeHttpUrl(body.urlTemplate.replace(/SSS/g, "001").replace(/AAA/g, "001"))
        if (!probe) return fail("Enter a valid public https URL template")
        urlTemplate = body.urlTemplate.replace(/[<>]/g, "").trim().slice(0, 1000)
      }
      if (Array.isArray(body.recitations)) {
        if (body.recitations.length > 80) return fail("Too many recitations in one request (max 80)")
        for (const t of body.recitations) {
          const audioUrl = t.audioUrl ? safeHttpUrl(t.audioUrl) : null
          if (t.audioUrl && !audioUrl) return fail("Invalid audio link in recitations")
          if (audioUrl && !isDirectAudioUrl(audioUrl)) return fail("Recitations need direct audio links (.mp3, .m4a, .ogg, .wav, .opus)")
          recitations.push({
            title: cleanText(t.title, 200) || "Recitation",
            surahId: cleanNumber(t.surahId, 1, 114),
            ayahNumber: cleanNumber(t.ayahNumber, 1, 300),
            audioUrl,
            sourceUrl: safeHttpUrl(t.sourceUrl),
            episodeGuid: cleanText(t.episodeGuid, 500),
            durationSec: cleanNumber(t.durationSec, 0, 86400),
          })
        }
      }
    }

    if (!name) return fail("Enter a reciter name")
    if (!urlTemplate && !recitations.length && !uploaded) {
      return fail("Add at least one direct audio link, podcast RSS feed, uploaded audio file, or SSS/AAA URL template")
    }

    try {
      const created = await db.customReciter.create({
        data: {
          name,
          nameArabic,
          style,
          riwayah,
          country,
          source: sourceUrl && /rss|xml|feed|podcast/i.test(sourceUrl) ? "podcast" : source,
          level: urlTemplate && /AAA/.test(urlTemplate) ? "ayah" : urlTemplate ? "surah" : level,
          urlTemplate,
          attribution,
          sourceUrl,
          createdById: actor.id,
          recitations: {
            create: recitations.map((t, idx) => ({
              title: t.title || "Recitation",
              surahId: t.surahId ?? null,
              ayahNumber: t.ayahNumber ?? null,
              audioUrl: t.audioUrl ?? null,
              ...(idx === 0 && uploaded ? { storagePath: uploaded.storagePath, mimeType: uploaded.mimeType } : {}),
              sourceUrl: t.sourceUrl ?? null,
              episodeGuid: t.episodeGuid ?? null,
              durationSec: t.durationSec ?? null,
              sortIndex: idx,
            })),
          },
        },
        include: { recitations: true },
      })
      // If multipart supplied both an upload and a direct link, store the upload as an extra track.
      if (uploaded && recitations.some((t) => t.audioUrl)) {
        await db.customRecitation.create({
          data: {
            reciterId: created.id,
            title: uploadTitle || `${name} (uploaded audio)`,
            storagePath: uploaded.storagePath,
            mimeType: uploaded.mimeType,
            sortIndex: recitations.length,
          },
        })
      }
      clearReciterCatalogCache()
      await db.auditLog.create({
        data: { actorId: actor.id, actorEmail: actor.email, action: "reciter.create", entity: "CustomReciter", entityId: created.id, metaJson: JSON.stringify({ name, source: created.source, tracks: created.recitations.length }) },
      })
      return ok({ reciter: created })
    } catch (err) {
      if (uploaded) await removeMediaFile(uploaded.storagePath)
      throw err
    }
  } catch (err) {
    return handleError(err)
  }
}
