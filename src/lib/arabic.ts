// Qareen — Arabic text utilities.
// Canonical Qur'anic text is NEVER mutated by these helpers; they operate on
// copies for presentation, search, and exercise generation only.

/** Bismillah as it appears in the Uthmani Hafs edition (codepoint-exact). */
export const BISMILLAH_UTHMANI =
  "\u0628\u0650\u0633\u0652\u0645\u0650 \u0671\u0644\u0644\u0651\u064e\u0647\u0650 \u0671\u0644\u0631\u0651\u064e\u062d\u0652\u0645\u064e\u0670\u0646\u0650 \u0671\u0644\u0631\u0651\u064e\u062d\u0650\u064a\u0645\u0650"

/**
 * Presentation split: this edition embeds Bismillah at the start of ayah 1 of
 * every surah except Al-Fatiha (1:1 IS Bismillah) and At-Tawbah (9, none).
 * Returns the bismillah line + remaining text when an exact prefix match is
 * found; otherwise the text is returned untouched.
 */
export function splitBismillah(text: string): { bismillah: string | null; rest: string } {
  if (text.startsWith(BISMILLAH_UTHMANI + " ")) {
    return { bismillah: BISMILLAH_UTHMANI, rest: text.slice(BISMILLAH_UTHMANI.length + 1) }
  }
  if (text === BISMILLAH_UTHMANI) {
    return { bismillah: BISMILLAH_UTHMANI, rest: "" }
  }
  return { bismillah: null, rest: text }
}

/** Diacritics & marks to ignore for search (never for display). */
const HARAKAT = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g

/**
 * Normalize Arabic for SEARCH ONLY: strips harakat/tatweel/small marks,
 * folds alef/hamza forms, uniform hamza seat, ta marbuta->ha? (kept distinct),
 * ya->alef maqsura folding. Canonical stored text is never normalized.
 */
export function normalizeArabic(input: string): string {
  return input
    .replace(/[\u0622\u0623\u0625\u0627\u0671\u0672\u0673]/g, "\u0627")
    .replace(/[\u0624]/g, "\u0648")
    .replace(/[\u0626\u0649\u064A]/g, "\u064A")
    .replace(HARAKAT, "")
    .replace(/[\u200F\u200E\uFEFF]/g, "")
    .trim()
    .toLowerCase()
}

/** Split ayah text into words on spaces (canonical segmentation). */
export function ayahWords(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0)
}

// ── Mushaf-true display words ──────────────────────────────────────────────
// The Tanzil Uthmani edition delivers Quranic annotation signs (pause marks
// ۛ ۚ ۖ, rub signs ۞, ayah-end ornaments) as separate space-delimited tokens.
// In the printed Mushaf they sit attached to the END of the word they govern,
// never as floating glyphs between words. These helpers group them back onto
// the previous word for DISPLAY ONLY — the canonical stored text is never
// modified.

/** A token is a recitable word when it contains at least one Arabic letter. */
const QURAN_LETTER = /[\u0621-\u064A\u066E-\u0673\u06D2\u06D3]/
export function isQuranicWordToken(token: string): boolean {
  return QURAN_LETTER.test(token)
}

export type QuranDisplayWord = {
  /** Display text: the word with its Quranic annotation signs attached. */
  text: string
  /** True when this entry is a recitable word (has Arabic letters). */
  arabic: boolean
  /** Index of the word's base token in the raw space-split tokenization. */
  tokenIndex: number
}

/** Group raw tokens into Mushaf-style display words (marks attach to the previous word). */
export function quranDisplayWords(text: string): QuranDisplayWord[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean)
  const out: QuranDisplayWord[] = []
  tokens.forEach((tok, tokenIndex) => {
    const arabic = isQuranicWordToken(tok)
    if (!arabic && out.length) {
      out[out.length - 1].text += tok
      return
    }
    out.push({ text: tok, arabic, tokenIndex })
  })
  return out
}

/** Ayah text with Quranic annotation signs attached to their word (display form). */
export function quranDisplayText(text: string): string {
  return quranDisplayWords(text).map((w) => w.text).join(" ")
}

/**
 * The ayah's own text as displayed: this edition embeds the Bismillah at the
 * start of ayah 1 of every surah except Al-Fatiha (where 1:1 IS the Bismillah)
 * and At-Tawbah (none), so only that presentation prefix is removed before
 * annotation marks are attached to their words. 1:1 is never emptied.
 */
export function quranAyahText(uthmani: string, surahId?: number, ayahNumber = 1): string {
  if (ayahNumber === 1 && surahId !== 1 && surahId !== 9 && uthmani.startsWith(BISMILLAH_UTHMANI + " ")) {
    return uthmani.slice(BISMILLAH_UTHMANI.length + 1)
  }
  return uthmani
}

export function quranDisplayAyahText(uthmani: string, surahId?: number, ayahNumber = 1): string {
  return quranDisplayText(quranAyahText(uthmani, surahId, ayahNumber))
}

/**
 * Break an ayah into two fragments at a word boundary, used by
 * "complete the ayah" exercises. Returns null for very short ayat.
 */
export function splitForCompletion(text: string, cutRatio = 0.5): { head: string; tail: string } | null {
  const words = ayahWords(text)
  if (words.length < 4) return null
  const cut = Math.max(1, Math.min(words.length - 2, Math.round(words.length * cutRatio)))
  return { head: words.slice(0, cut).join(" "), tail: words.slice(cut).join(" ") }
}

/** Deterministic PRNG (mulberry32) for stable quiz/seed generation. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
