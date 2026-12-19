// Qareen — canonical corpus cache for search (in-process, warmed on first use).
// Canonical text lives in SQLite; this cache exists ONLY for search/quiz speed.
// Content is read-only: nothing writes back to the DB from here.
import { db } from "@/lib/db"
import { normalizeArabic } from "@/lib/arabic"

export type CachedAyah = {
  surahId: number
  ayahNumber: number
  globalNumber: number
  juz: number
  page: number
  uthmani: string
  uthmaniNorm: string
  words: string[]
  translation: string
  translationNorm: string
  transliteration: string
}

type SurahMeta = { id: number; nameArabic: string; nameEnglish: string; nameTranslation: string; ayahCount: number; revelationType: string }

let cache: CachedAyah[] | null = null
let surahMeta: SurahMeta[] | null = null
let surahIndex: Map<number, CachedAyah[]> | null = null

export async function getCorpus(): Promise<CachedAyah[]> {
  if (cache) return cache
  const texts = await db.ayah.findMany({
    orderBy: [{ globalNumber: "asc" }],
    select: { surahId: true, numberInSurah: true, globalNumber: true, juz: true, page: true, texts: { select: { text: true, edition: { select: { code: true } } } } },
  })
  const built: CachedAyah[] = texts.map((a: any) => {
    const byCode = new Map<string, string>((a.texts as Array<{ text: string; edition: { code: string } }>).map((t) => [t.edition.code, t.text]))
    const uthmani = byCode.get("quran-uthmani") ?? ""
    const translation = byCode.get("en.sahih") ?? ""
    const transliteration = byCode.get("en.transliteration") ?? ""
    return {
      surahId: a.surahId as number,
      ayahNumber: a.numberInSurah as number,
      globalNumber: a.globalNumber as number,
      juz: a.juz as number,
      page: a.page as number,
      uthmani,
      uthmaniNorm: normalizeArabic(uthmani),
      words: uthmani.split(/\s+/).filter(Boolean),
      translation,
      translationNorm: normalizeArabic(translation),
      transliteration,
    }
  })
  cache = built
  surahIndex = new Map<number, CachedAyah[]>()
  for (const a of built) {
    const list = surahIndex.get(a.surahId) ?? []
    list.push(a)
    surahIndex.set(a.surahId, list)
  }
  return built
}

export async function getSurahMeta(): Promise<SurahMeta[]> {
  if (surahMeta) return surahMeta
  const surahs = await db.surah.findMany({ orderBy: { id: "asc" } })
  const built: SurahMeta[] = surahs.map((s) => ({
    id: s.id,
    nameArabic: s.nameArabic,
    nameEnglish: s.nameEnglish,
    nameTranslation: s.nameTranslation,
    ayahCount: s.ayahCount,
    revelationType: s.revelationType,
  }))
  surahMeta = built
  return built
}

export async function getSurahAyat(surahId: number): Promise<CachedAyah[]> {
  await getCorpus()
  return surahIndex?.get(surahId) ?? []
}

export async function getAyah(surahId: number, ayahNumber: number): Promise<CachedAyah | null> {
  const list = await getSurahAyat(surahId)
  return list.find((a) => a.ayahNumber === ayahNumber) ?? null
}

export async function getAyahGlobal(globalNumber: number): Promise<CachedAyah | null> {
  const corpus = await getCorpus()
  return corpus.find((a) => a.globalNumber === globalNumber) ?? null
}
