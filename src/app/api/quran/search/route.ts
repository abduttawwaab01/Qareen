import { NextRequest } from "next/server"
import { getCorpus, getSurahMeta } from "@/lib/corpus"
import { normalizeArabic } from "@/lib/arabic"
import { fail, handleError, ok, rateLimit, clientIp } from "@/lib/server-utils"

/**
 * Search across: ayah references, normalized Arabic, English translations,
 * transliteration, and surah names. Canonical stored text is never modified —
 * normalization happens at query time on in-memory copies.
 */
export async function GET(req: NextRequest) {
  try {
    if (!rateLimit(`search:${clientIp(req)}`, 60, 60_000)) return fail("Slow down a little, too many searches", 429)
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim()
    if (q.length < 2) return ok({ groups: [], query: q })
    const limit = 40

    // 1) reference pattern "2:255"
    const refMatch = q.match(/^(\d{1,3})\s*[:\-.]\s*(\d{1,3})$/)
    const groups: Record<string, unknown[]> = { references: [], ayat: [], translations: [], surahNames: [] }

    if (refMatch) {
      const s = Number(refMatch[1])
      const a = Number(refMatch[2])
      const corpus = await getCorpus()
      const hit = corpus.find((c) => c.surahId === s && c.ayahNumber === a)
      if (hit) groups.references.push(toResult(hit))
    }

    const nq = normalizeArabic(q)
    const corpus = await getCorpus()
    const meta = (await getSurahMeta()) ?? []

    // 2) surah names (English/transliteration/translation/Arabic)
    const ql = q.toLowerCase()
    for (const s of meta) {
      if (
        s.nameEnglish.toLowerCase().includes(ql) ||
        s.nameTranslation.toLowerCase().includes(ql) ||
        normalizeArabic(s.nameArabic).includes(nq) ||
        String(s.id) === q
      ) {
        groups.surahNames.push({ surahId: s.id, nameEnglish: s.nameEnglish, nameArabic: s.nameArabic, nameTranslation: s.nameTranslation, ayahCount: s.ayahCount, revelationType: s.revelationType })
        if (groups.surahNames.length >= 10) break
      }
    }

    // 3) Arabic matches
    for (const a of corpus) {
      if (a.uthmaniNorm.includes(nq)) {
        groups.ayat.push(toResult(a))
        if (groups.ayat.length >= limit) break
      }
    }

    // 4) English translation matches
    if (groups.ayat.length < limit) {
      const nql = nq
      for (const a of corpus) {
        if (a.translationNorm.includes(nql)) {
          const exists = (groups.ayat as { surahId: number; ayahNumber: number }[]).some((r) => r.surahId === a.surahId && r.ayahNumber === a.ayahNumber)
          if (!exists) {
            groups.translations.push(toResult(a))
            if (groups.translations.length >= limit) break
          }
        }
      }
    }

    return ok({
      query: q,
      groups,
      counts: {
        references: groups.references.length,
        ayat: groups.ayat.length,
        translations: groups.translations.length,
        surahNames: groups.surahNames.length,
      },
      attribution: "Search runs against the verified corpus (Tanzil.net Uthmani Hafs) and Saheeh International translation, loaded read-only in memory.",
    })
  } catch (err) {
    return handleError(err)
  }
}

function toResult(a: { surahId: number; ayahNumber: number; juz: number; page: number; uthmani: string; translation: string; transliteration: string }) {
  return { surahId: a.surahId, ayahNumber: a.ayahNumber, juz: a.juz, page: a.page, uthmani: a.uthmani, translation: a.translation, transliteration: a.transliteration }
}
