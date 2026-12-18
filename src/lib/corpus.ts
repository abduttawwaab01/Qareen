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

let cache: CachedAyah[] | null = null
let surahMeta: { id: number; nameArabic: string; nameEnglish: string; nameTranslation: string; ayahCount: number; revelationType: string }[] | null = null
let surahIndex: Map<number, CachedAyah[]> | null = null

export async function getCorpus(): Promise<CachedAyah[]> {
  if (cache) return cache
  const texts = await db.ayah.findMany({
    orderBy: { globalNumber: "asc" },
    select: { surahId: true, numberInSurah: true, globalNumber: true, juz: true, page: true, texts: { select: { text: true, edition: { select: { code: true } } } } },
  })
  cache = texts.map((a) => {
    const byCode = new Map(a.texts.map((t) => [t.edition.code, t.text]))
    const uthmani = byCode.get("quran-uthmani") ?? ""
    const translation = byCode.get("en.sahih") ?? ""
    const transliteration = byCode.get("en.transliteration") ?? ""
    return {
      surahId: a.surahId,
      ayahNumber: a.numberInSurah,
      globalNumber: a.globalNumber,
      juz: a.juz,
      page: a.page,
      uthmani,
      uthmaniNorm: normalizeArabic(uthmani),
      words: uthmani.split(/\s+/).filter(Boolean),
      translation,
      translationNorm: normalizeArabic(translation),
      transliteration,
    }
  })
  surahIndex = new Map()
  for (const a of cache) {
    const list = surahIndex.get(a.surahId) ?? []
    list.push(a)
    surahIndex.set(a.surahId, list)
  }
  return cache
}

export async function getSurahMeta() {
  if (surahMeta) return surahMeta
  const surahs = await db.surah.findMany({ orderBy: { id: "asc" } })
  surahMeta = surahs.map((s) => ({
    id: s.id,
    nameArabic: s.nameArabic,
    nameEnglish: s.nameEnglish,
    nameTranslation: s.nameTranslation,
    ayahCount: s.ayahCount,
    revelationType: s.revelationType,
  }))
  return surahMeta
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
