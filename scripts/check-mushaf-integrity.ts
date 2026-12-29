#!/usr/bin/env npx tsx
/**
 * Mushaf integrity check — canonical text, ayah order, Mushaf pages, and
 * canonical-first tajweed colouring across all 114 surahs / 6,236 ayat.
 *
 * Run: npx tsx scripts/check-mushaf-integrity.ts [--fix-page-start]
 */
import { readFileSync } from "fs"
import { join } from "path"
import { canonicalTajweedWords } from "../src/lib/tajweed-canonical"
import { isQuranicWordToken, quranAyahText, quranDisplayText, quranDisplayWords } from "../src/lib/arabic"

type CorpusAyah = {
  s: number; a: number; g: number; t: string
  j: number; h: number; p: number; m: number; sj: number
  en: string; tr: string
}
type Corpus = {
  meta: { source: string; editions: Record<string, string>; ayahsTotal: number }
  surahs: { id: number; ayahCount: number }[]
  ayahs: CorpusAyah[]
}

const DATA = join(__dirname, "data")
const corpus: Corpus = JSON.parse(readFileSync(join(DATA, "corpus.json"), "utf8"))
const fix = process.argv.includes("--fix-page-start")

let failures = 0
const fail = (msg: string) => { failures++; console.error("FAIL:", msg) }

// 1) Canonical corpus order must follow the Mushaf: globalNumber ascending,
//    surah ascending, numberInSurah ascending, and monotonic divisions.
for (let i = 1; i < corpus.ayahs.length; i++) {
  const prev = corpus.ayahs[i - 1]
  const cur = corpus.ayahs[i]
  if (cur.g !== prev.g + 1) fail(`globalNumber break at ${cur.s}:${cur.a}`)
  const order = cur.s > prev.s || (cur.s === prev.s && cur.a === prev.a + 1)
  if (!order) fail(`Mushaf ayah order break at ${cur.s}:${cur.a} after ${prev.s}:${prev.a}`)
  for (const key of ["p", "j", "h", "m"] as const) {
    if (cur[key] < prev[key]) fail(`${key} decreases at ${cur.s}:${cur.a}`)
  }
}
if (corpus.ayahs.length !== 6236) fail(`Expected 6236 ayat, got ${corpus.ayahs.length}`)

const firstPage = new Map<number, number>()
const byRef = new Map<string, CorpusAyah>()
const countBySurah = new Map<number, number>()
for (const a of corpus.ayahs) {
  firstPage.set(a.s, Math.min(firstPage.get(a.s) ?? 999, a.p))
  byRef.set(`${a.s}:${a.a}`, a)
  countBySurah.set(a.s, (countBySurah.get(a.s) ?? 0) + 1)
}

// 2) Every rendered ayah — with or without tajweed colouring — must show the
//    canonical Tanzil Uthmani text verbatim, in Mushaf word order. Quranic
//    annotation tokens are grouped onto the word they govern for display, so
//    the display words' joined text equals the canonical display text and the
//    underlying Arabic letter sequence/order is unchanged. Every real Arabic
//    word carries its WBW index; only leading annotation-only entries are -1.
for (const s of corpus.surahs) {
  const markup: Record<string, string> = JSON.parse(
    readFileSync(join(__dirname, "..", "public", "app", "data", "tajweed-markup", `${s.id}.json`), "utf8"),
  ).ayat
  if (countBySurah.get(s.id) !== s.ayahCount) fail(`Surah ${s.id} ayah count ${countBySurah.get(s.id)} != ${s.ayahCount}`)
  for (let a = 1; a <= s.ayahCount; a++) {
    const ayah = byRef.get(`${s.id}:${a}`)!
    const bismillahSplit = a === 1 && s.id !== 1 && s.id !== 9
    const rawAyah = quranAyahText(ayah.t, s.id, a)
    const rawTokens = rawAyah.split(/\s+/).filter(Boolean)
    const displayWords = quranDisplayWords(rawAyah)
    const displayText = quranDisplayText(rawAyah)
    const plain = canonicalTajweedWords(rawAyah, null, bismillahSplit)
    const coloured = canonicalTajweedWords(rawAyah, markup[String(a)], bismillahSplit)
    const plainText = plain.map((w) => w.segs.map((x) => x.text).join("")).join(" ")
    const colouredText = coloured.map((w) => w.segs.map((x) => x.text).join("")).join(" ")

    if (plainText !== displayText) fail(`Plain display text differs from canonical at ${s.id}:${a}`)
    if (colouredText !== displayText) fail(`Tajweed coloured text differs from canonical at ${s.id}:${a}`)
    if (rawTokens.join("") !== displayText.split(" ").join("")) {
      fail(`Display grouping lost/reordered canonical characters at ${s.id}:${a}`)
    }
    if (displayWords.map((w) => w.text).join("") !== rawTokens.join("")) {
      fail(`Display words are not the canonical token sequence at ${s.id}:${a}`)
    }
    const rawArabic = rawTokens.filter(isQuranicWordToken)
    const displayArabic = displayWords.filter((w) => w.arabic)
    if (rawArabic.length !== displayArabic.length) {
      fail(`Arabic word count changed at ${s.id}:${a}`)
    } else {
      for (let i = 0; i < rawArabic.length; i++) {
        if (!displayArabic[i].text.startsWith(rawArabic[i])) {
          fail(`Canonical Arabic word order/letters changed at ${s.id}:${a} word ${i}`)
          break
        }
      }
    }
    for (const [label, words] of [["plain", plain], ["coloured", coloured]] as const) {
      if (words.length !== displayWords.length) {
        fail(`Word entry count (${label}) differs at ${s.id}:${a}`)
        continue
      }
      for (let i = 0; i < words.length; i++) {
        const dw = displayWords[i]
        if (words[i].canonicalText !== dw.text) fail(`Canonical word text (${label}) differs at ${s.id}:${a} word ${i}`)
        if (dw.arabic) {
          if (words[i].wbwIndex !== dw.tokenIndex || words[i].wbwIndex < 0) {
            fail(`Invalid WBW index (${label}) at ${s.id}:${a} word ${i}`)
          }
        } else if (words[i].wbwIndex !== -1) {
          fail(`Annotation-only entry must have wbwIndex -1 (${label}) at ${s.id}:${a} word ${i}`)
        }
      }
    }
  }
}

// 3) Surah.pageStart in the database must be the FIRST page of each surah.
async function checkDb() {
  const { createNodeClient } = await import("../prisma/client")
  const db = createNodeClient()
  try {
    const surahs = await db.surah.findMany({ select: { id: true, pageStart: true } })
    if (surahs.length !== 114) fail(`DB has ${surahs.length} surahs, expected 114`)
    let wrong = 0
    for (const s of surahs) {
      const expected = firstPage.get(s.id) ?? 1
      if (s.pageStart !== expected) {
        wrong++
        if (fix) await db.surah.update({ where: { id: s.id }, data: { pageStart: expected } })
        else if (wrong <= 5) fail(`Surah ${s.id}: pageStart ${s.pageStart}, should be ${expected} (Mushaf first page)`)
      }
    }
    if (fix) console.log(`Updated pageStart for ${wrong} surah(s) to their canonical Mushaf first page.`)
    else if (wrong) fail(`${wrong} surah(s) have an incorrect pageStart`)
    else console.log("All 114 surahs have the correct Mushaf first page.")

    const ayahs = await db.ayah.findMany({
      orderBy: { globalNumber: "asc" },
      select: { surahId: true, numberInSurah: true, globalNumber: true, page: true },
    })
    if (ayahs.length !== 6236) fail(`DB has ${ayahs.length} ayat, expected 6236`)
    for (let i = 0; i < ayahs.length; i++) {
      const c = corpus.ayahs[i]
      const d = ayahs[i]
      if (d.globalNumber !== c.g || d.surahId !== c.s || d.numberInSurah !== c.a || d.page !== c.p) {
        fail(`DB ayah ${i} differs from canonical ${c.s}:${c.a}`)
        break
      }
    }
  } finally {
    await db.$disconnect()
  }
}

checkDb()
  .then(() => {
    if (failures) { console.error(`\n${failures} failure(s)`); process.exit(1) }
    console.log("Mushaf integrity ok: 114 surahs, 6236 ayat, canonical text and order, canonical tajweed colours.")
  })
  .catch((e) => { console.error(e); process.exit(1) })
