import { NextRequest } from "next/server"
import { fail, handleError, ok, rateLimit, clientIp } from "@/lib/server-utils"
import { externalJson } from "@/lib/external-fetch"

// Tafsir proxy — English Tafsir Ibn Kathir (abridged) via AlQuran.cloud.
// Rate-limited per client; in-memory LRU cache keeps provider load respectful.
// Attribution is always attached to the response.
const CACHE_MAX = 400
const cache = new Map<string, { text: string; at: number }>()

export async function GET(req: NextRequest) {
  try {
    if (!rateLimit(`tafsir:${clientIp(req)}`, 30, 60_000)) return fail("Too many tafsir requests, please pause a moment", 429)
    const sp = new URL(req.url).searchParams
    const surah = Number(sp.get("surah"))
    const ayah = Number(sp.get("ayah"))
    if (!Number.isInteger(surah) || surah < 1 || surah > 114 || !Number.isInteger(ayah) || ayah < 1) {
      return fail("Provide valid surah & ayah")
    }
    const key = `${surah}:${ayah}`
    const hit = cache.get(key)
    if (hit) return ok({ ...hit, cached: true })

    const body = await externalJson<{ code: number; data?: { text?: string } }>(`https://api.alquran.cloud/v1/ayah/${key}/en.tafisr-ibn-kathir`)
    const text = body && body.code === 200 ? body.data?.text ?? null : null
    if (!text) {
      return ok({ text: null, note: "Tafsir is temporarily unavailable for this ayah. Please try again later.", attribution: "Tafsir Ibn Kathir (English, abridged) via AlQuran.cloud" })
    }
    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value
      if (oldest) cache.delete(oldest)
    }
    cache.set(key, { text, at: Date.now() })
    return ok({
      text,
      cached: false,
      attribution: "Tafsir Ibn Kathir (English, abridged) via AlQuran.cloud — an interpretation, clearly distinct from the Qur'anic text",
    })
  } catch {
    // graceful degradation: reader must still work when the provider is unreachable
    return ok({ text: null, note: "Tafsir could not be fetched right now (offline or provider unreachable).", attribution: "Tafsir Ibn Kathir (English, abridged) via AlQuran.cloud" })
  }
}
