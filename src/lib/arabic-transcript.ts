// Reconstruct readable, joined Arabic from recitation transcripts.
//
// Quran Lab TajweedFormer's `chunk.decoded.text` is the model's 38-token CTC
// vocabulary joined with spaces, e.g. "ب i س م i | ل aa ه i". Rendering that
// raw string shows isolated Arabic letters (no joining) and Latin vowel tokens,
// and scoring it splits one spoken word into several fake "words".
//
// This module maps the documented vocabulary back into flowing Arabic words:
//   • consonant tokens (ب، س، م، …) concatenate inside a word so Arabic shapes
//   • short vowel tokens (a, i, u) become harakat on the preceding consonant
//   • long vowel tokens (aa, ii, uu) become harakat + ا / ي / و
//   • the word bar (|) and `decoded.words` boundaries become word spaces
// It also joins letter-spaced Arabic from other ASR engines. Display and scoring
// both use the joined Arabic; the underlying ayah text is never modified.

import { normalizeForRecitation } from "./recite-check"

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/
const ARABIC_BASE = /[\u0621-\u064A\u066E-\u066F\u0671-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/

/** TajweedFormer tj3 vocabulary, in token-id order (Quran Lab quran-g2p tokens.txt). */
export const QURANLAB_TOKENS = [
  "<blk>", "|", "ء", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س",
  "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و",
  "ي", "ں", "a", "i", "u", "aa", "ii", "uu", "<foreign>",
] as const

const SHORT_VOWELS: Record<string, string> = {
  a: "\u064E", // fatha
  i: "\u0650", // kasra
  u: "\u064F", // damma
}

const LONG_VOWELS: Record<string, { mark: string; letter: string }> = {
  aa: { mark: "\u064E", letter: "\u0627" }, // fatha + alef madd
  ii: { mark: "\u0650", letter: "\u064A" }, // kasra + yeh madd
  uu: { mark: "\u064F", letter: "\u0648" }, // damma + waw madd
}

const VOCAB = new Set<string>(QURANLAB_TOKENS)

function arabicBaseCount(s: string): number {
  return (s.match(new RegExp(ARABIC_BASE, "g")) || []).length
}

function tokenName(t: unknown): string {
  if (typeof t === "string") return t.trim().toLowerCase()
  if (!t || typeof t !== "object") return ""
  const o = t as { name?: unknown; text?: unknown; id?: unknown }
  if (typeof o.name === "string" && o.name.trim()) return o.name.trim().toLowerCase()
  if (typeof o.text === "string" && o.text.trim()) return o.text.trim().toLowerCase()
  if (typeof o.id === "number") return (QURANLAB_TOKENS[o.id] || "").toLowerCase()
  return ""
}

/** Join one token sequence (one word, or several separated by `|`) into Arabic. */
function tokensToArabic(tokens: unknown[]): string {
  const chars: string[] = []
  let lastConsonant = -1
  const vocalize = (mark: string) => {
    if (lastConsonant >= 0) chars[lastConsonant] += mark
  }
  for (const raw of tokens) {
    const name = tokenName(raw)
    if (!name || name === "<blk>" || name === "<foreign>") continue
    if (name === "|") {
      if (chars.length && chars[chars.length - 1] !== " ") chars.push(" ")
      lastConsonant = -1
      continue
    }
    const short = SHORT_VOWELS[name]
    if (short) { vocalize(short); continue }
    const long = LONG_VOWELS[name]
    if (long) {
      vocalize(long.mark)
      chars.push(long.letter)
      continue
    }
    if (ARABIC.test(name)) {
      // Consonant tokens are single letters; concatenate to restore shaping.
      chars.push(name)
      if (ARABIC_BASE.test(name) && name.length === 1) lastConsonant = chars.length - 1
    }
  }
  return chars.join("").replace(/\s+/g, " ").trim()
}

function isQuranLabTokenStream(text: string): boolean {
  const parts = text.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) return false
  if (parts.includes("|")) return parts.every((p) => VOCAB.has(p) || ARABIC.test(p))
  const inVocab = parts.filter((p) => VOCAB.has(p)).length
  return inVocab === parts.length && parts.length >= 3
}

/** Keep only Arabic-script parts plus harmless Arabic punctuation/digits. */
export function stripNonArabic(text: string): string {
  const t = (text || "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim()
  if (!t) return ""
  const arabic = (t.match(new RegExp(ARABIC, "g")) || []).length
  const latin = (t.match(/[A-Za-z]/g) || []).length
  if (!arabic) return ""
  if (latin > 0) {
    return t
      .split(/\s+/)
      .filter((w) => ARABIC.test(w) || /^[0-9،؟.!:؛\-]+$/.test(w))
      .join(" ")
      .trim()
  }
  return t
}

/** True when most space-separated fragments are single-letter units. */
export function isLetterSpacedArabic(text: string): boolean {
  const parts = text.split(/\s+/).filter(Boolean)
  if (parts.length < 2) return false
  let single = 0
  let arabParts = 0
  for (const p of parts) {
    if (!ARABIC.test(p)) continue
    arabParts++
    if (arabicBaseCount(p) <= 1) single++
  }
  return arabParts >= 2 && single / arabParts >= 0.55
}

/** Remove spaces between Arabic fragments so the script shapes/joins. */
export function joinArabicLetters(text: string): string {
  return text.replace(new RegExp(`(${ARABIC.source})\\s+(?=${ARABIC.source})`, "g"), "$1")
}

function compact(s: string): string {
  return normalizeForRecitation(s).replace(/\s+/g, "")
}

/**
 * Display-ready transcript for non-tokenised ASR (local Whisper, Web Speech).
 * Joins letter-spaced Arabic and re-inserts word boundaries using the ayah's
 * expected words when needed. Never alters the canonical ayah text.
 */
export function formatArabicTranscript(raw: string, expectedWords: string[] = []): string {
  const cleaned = stripNonArabic(raw)
  if (!cleaned) return ""
  if (!isLetterSpacedArabic(cleaned)) return cleaned

  const joined = joinArabicLetters(cleaned)
  const stream = compact(joined)
  if (!stream || expectedWords.length < 2) return joined

  const words = expectedWords.map((w) => ({ original: w, norm: compact(w) })).filter((w) => w.norm)
  if (!words.length) return joined

  const n = words.length
  const dp = new Array<number>(n + 1).fill(-1e9)
  const prev = new Array<number>(n + 1).fill(-1)
  dp[0] = 0
  for (let i = 1; i <= n; i++) {
    const nw = words[i - 1].norm
    const idx = stream.indexOf(nw)
    if (idx >= 0) {
      const score = dp[i - 1] + nw.length * 2 - idx * 0.1
      if (score > dp[i]) { dp[i] = score; prev[i] = idx }
    }
    if (dp[i - 1] > dp[i]) { dp[i] = dp[i - 1]; prev[i] = -2 } // skip word
  }

  const chosen: string[] = []
  let idx = n
  while (idx > 0) {
    const p = prev[idx]
    if (p === -2) idx--
    else if (p >= 0) { chosen.unshift(words[idx - 1].original); idx-- }
    else break
  }
  if (chosen.length >= Math.max(2, Math.floor(words.length * 0.25))) return chosen.join(" ")
  return joined
}

/**
 * Format a Quran Lab `chunk.decoded` (or any decoded-like object) into joined
 * Arabic. Uses `words` (already split on the SDK's word bar) or `tokens` when
 * present, otherwise falls back to detecting the token-name text format.
 */
export function formatDecodedArabic(decoded: any, expectedWords: string[] = []): string {
  if (!decoded) return ""
  if (Array.isArray(decoded.words) && decoded.words.length) {
    const words = decoded.words
      .map((w: any) => (Array.isArray(w?.tokens) && w.tokens.length ? tokensToArabic(w.tokens) : (typeof w?.text === "string" ? formatArabicTranscript(w.text) : "")))
      .filter(Boolean)
    if (words.length) return words.join(" ")
  }
  if (Array.isArray(decoded.tokens) && decoded.tokens.length) {
    return tokensToArabic(decoded.tokens)
  }
  if (typeof decoded.text === "string" && decoded.text.trim()) {
    if (isQuranLabTokenStream(decoded.text)) return tokensToArabic(decoded.text.trim().split(/\s+/))
    return formatArabicTranscript(decoded.text, expectedWords)
  }
  return ""
}
