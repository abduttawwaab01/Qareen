// Canonical-first tajweed colouring.
//
// The reader's Qur'an text is ALWAYS the verbatim Tanzil.net Uthmani Hafs
// corpus. The bundled Dar Al-Maarifah colour-mushaf markup uses a slightly
// different Uthmani orthography (e.g. ذَٲلِكَ vs ذَٰلِكَ, ٱلْكِتَـٰبُ vs
// ٱلْكِتَٰبُ), so its letters must never be displayed in place of the
// canonical text. Instead its rule markers are aligned onto the canonical
// letters word by word and letter by letter, and only the colour spans come
// from the markup.

import {
  parseTajweedMarkup,
  rulesInSegments,
  stripLeadingBismillah,
  type TajweedRule,
  type TajweedSegment,
} from "./tajweed-markup"
import { isQuranicWordToken, quranDisplayWords } from "./arabic"

export type CanonicalTajweedWord = {
  segs: TajweedSegment[]
  rules: TajweedRule[]
  canonicalText: string
  wbwIndex: number
}

const LETTER = /[\u0621-\u064A\u066E-\u0673\u06D2\u06D3]/

function isLetter(ch: string): boolean {
  return LETTER.test(ch)
}

/** Fold orthographic variants for letter alignment (display text is untouched). */
function letterKey(ch: string): string {
  const folded =
    "\u0671\u0625\u0623\u0622\u0672\u0673" .includes(ch) ? "\u0627" : // ٱ إ أ آ ٲ ٳ → ا
    ch === "\u0649" ? "\u064A" : // ى → ي
    ch === "\u0629" ? "\u0647" : // ة → ه
    ch === "\u0624" ? "\u0648" : // ؤ → و
    ch === "\u0626" ? "\u064A" : // ئ → ي
    ch === "\u066E" ? "\u0628" : // ٮ → ب
    ch === "\u066F" ? "\u062A" : // ٯ → ت
    ch === "\u06D2" ? "\u064A" : // ې → ي
    ch
  return folded
}

type Cluster = { key: string; text: string; rule: TajweedRule | null }

/** Group characters into base letters with their following marks, verbatim. */
function clusters(text: string, segmentRule: TajweedRule | null): { leading: string; clusters: Cluster[] } {
  let leading = ""
  const out: Cluster[] = []
  for (const ch of text) {
    if (isLetter(ch)) {
      out.push({ key: letterKey(ch), text: ch, rule: segmentRule })
    } else if (out.length) {
      const last = out[out.length - 1]
      last.text += ch
      if (segmentRule) last.rule = segmentRule
    } else {
      leading += ch
    }
  }
  return { leading, clusters: out }
}

/** Align canonical base letters to markup base letters with substitutions allowed. */
function mapRules(canonical: Cluster[], markup: Cluster[]): (TajweedRule | null)[] {
  const n = canonical.length
  const m = markup.length
  if (!n || !m) return canonical.map(() => null)
  const W = m + 1
  const score = new Int32Array((n + 1) * W)
  const back = new Uint8Array((n + 1) * W) // 0 diag, 1 up (markup gap), 2 left (canonical gap)
  const SUB = -1
  const MATCH = 3
  const GAP = -2

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = score[(i - 1) * W + (j - 1)] + (canonical[i - 1].key === markup[j - 1].key ? MATCH : SUB)
      const up = score[(i - 1) * W + j] + GAP
      const left = score[i * W + (j - 1)] + GAP
      let best = diag
      let dir = 0
      if (up > best) { best = up; dir = 1 }
      if (left > best) { best = left; dir = 2 }
      score[i * W + j] = best
      back[i * W + j] = dir
    }
  }
  const out: (TajweedRule | null)[] = new Array(n).fill(null)
  let i = n
  let j = m
  while (i > 0 && j > 0) {
    const dir = back[i * W + j]
    if (dir === 0) {
      out[i - 1] = markup[j - 1].rule
      i--; j--
    } else if (dir === 1) {
      i--
    } else {
      j--
    }
  }
  return out
}

/** Colour a canonical word using the rule markers of its aligned markup word. */
export function colourCanonicalWord(canonicalWord: string, markupWord: TajweedSegment[]): TajweedSegment[] {
  const canon = clusters(canonicalWord, null)
  const mark = { leading: "", clusters: [] as Cluster[] }
  for (const s of markupWord) {
    const c = clusters(s.text, s.rule)
    mark.leading += c.leading
    mark.clusters.push(...c.clusters)
  }
  const rules = mapRules(canon.clusters, mark.clusters)
  const segs: TajweedSegment[] = []
  const push = (text: string, rule: TajweedRule | null) => {
    if (!text) return
    const prev = segs[segs.length - 1]
    if (prev && prev.rule === rule) prev.text += text
    else segs.push({ text, rule })
  }
  push(canon.leading, null)
  canon.clusters.forEach((c, idx) => push(c.text, rules[idx]))
  return segs
}

const hasArabic = (s: string) => isQuranicWordToken(s)

/**
 * Build tappable canonical words with tajweed colours and rule metadata.
 * `displayText` is the canonical Tanzil Uthmani text (already without the
 * leading Bismillah when `bismillahSplit` applies).
 *
 * Quranic annotation signs (pause marks, ornaments) are attached to the word
 * they govern — display only, exactly as the printed Mushaf shows them — so
 * the joined word texts always equal `quranDisplayText(displayText)`.
 */
export function canonicalTajweedWords(
  displayText: string,
  markupRaw: string | null | undefined,
  bismillahSplit?: boolean,
): CanonicalTajweedWord[] {
  const display = quranDisplayWords(displayText)
  if (!display.length) return []
  const raw = markupRaw ? (bismillahSplit ? stripLeadingBismillah(parseTajweedMarkup(markupRaw)) : parseTajweedMarkup(markupRaw)) : null
  const markupGrouped: TajweedSegment[][] = []
  if (raw) {
    let cur: TajweedSegment[] = []
    for (const s of raw) {
      if (!s.text) continue
      const parts = s.text.split(/(\s+)/)
      for (const part of parts) {
        if (!part) continue
        if (/^\s+$/.test(part)) {
          if (cur.length) markupGrouped.push(cur)
          cur = []
        } else {
          cur.push({ text: part, rule: s.rule })
        }
      }
    }
    if (cur.length) markupGrouped.push(cur)
  }
  const arabicMarkup = markupGrouped.filter((w) => hasArabic(w.map((s) => s.text).join("")))
  let ordinal = 0
  return display.map(({ text, arabic, tokenIndex }) => {
    if (!arabic) {
      // Standalone annotation token with no preceding word: plain, untappable.
      return { segs: [{ text, rule: null }], rules: [], canonicalText: text, wbwIndex: -1 }
    }
    const mw = arabicMarkup[ordinal++] ?? []
    const segs = mw.length ? colourCanonicalWord(text, mw) : [{ text, rule: null }]
    return { segs, rules: rulesInSegments(mw).map((r) => r.rule), canonicalText: text, wbwIndex: tokenIndex }
  })
}
