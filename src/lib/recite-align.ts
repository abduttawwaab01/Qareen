import { normalizeForRecitation, wordSimilarity } from "./recite-check"
import { quranDisplayWords, splitBismillah } from "./arabic"

export type AlignVerdict = "correct" | "wrong" | "skipped"

export interface AlignedWord<T = string> {
  word: T
  verdict: AlignVerdict
  heard?: string
  expectedNorm: string
}

/**
 * Align heard words to expected words (Needleman-Wunsch). Returns per-expected
 * verdicts and the index of the last expected word that was actually matched
 * (correct or wrong) — useful as a monotonic "cursor" for follow-along.
 */
export function alignWordSequence(
  expectedWords: string[],
  spoken: string,
): { words: Array<{ word: string; verdict: AlignVerdict; heard?: string }>; cursor: number; heardWords: string[] } {
  const heard = normalizeForRecitation(spoken || "").split(/\s+/).filter(Boolean)
  const expected = expectedWords.map((w) => normalizeForRecitation(w))
  const n = expected.length
  const m = heard.length

  const sim = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  const matchScore = (i: number, j: number) => {
    const s = sim[i][j]
    const e = expected[i - 1]
    const h = heard[j - 1]
    const threshold = e.length >= 5 ? 0.72 : e.length >= 3 ? 0.75 : 1
    const ok = e === h || s >= threshold
    return ok ? 2 + s : -1.5 + s
  }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      sim[i][j] = wordSimilarity(expected[i - 1], heard[j - 1])
      const match = matchScore(i, j)
      dp[i][j] = Math.max(dp[i - 1][j - 1] + match, dp[i - 1][j] - 1, dp[i][j - 1] - 1)
    }
  }

  const matchedHeard: (number | null)[] = new Array(n).fill(null)
  const verdicts: AlignVerdict[] = new Array(n).fill("skipped")
  let i = n
  let j = m
  while (i > 0 && j > 0) {
    const match = matchScore(i, j)
    const isDiag = dp[i][j] === dp[i - 1][j - 1] + match
    const isUp = dp[i][j] === dp[i - 1][j] - 1
    if (isDiag && (!isUp || match >= -1)) {
      matchedHeard[i - 1] = j - 1
      verdicts[i - 1] = match > 0 ? "correct" : "wrong"
      i--; j--
    } else if (isUp) i--
    else j--
  }

  const words = expectedWords.map((word, idx) => ({
    word,
    verdict: verdicts[idx] ?? "skipped",
    heard: matchedHeard[idx] != null ? heard[matchedHeard[idx]!] : undefined,
  }))
  let cursor = -1
  for (let k = 0; k < words.length; k++) if (matchedHeard[k] != null) cursor = k
  return { words, cursor, heardWords: heard }
}

/**
 * Monotonic token-id alignment: map a stream of decoded CTC token ids to the
 * expected unit sequence from `model.reference.units()`. Returns the
 * follow-along cursor — the furthest word reached IN ORDER (every word before
 * it reached too) — plus a per-word reached mask.
 *
 * This is POSITION TRACKING only (no correctness judgement). It aligns the
 * decoded token stream to the expected units with a longest-common-subsequence
 * pass (order-preserving, tolerant of missing/extra tokens) and marks a word
 * reached only when SUBSTANTIAL evidence for that word was aligned: at least
 * half of its units (minimum two for words of three or more units). A single
 * stray vowel/consonant shared with a later word can no longer mark that word
 * as recited. There are no coverage/end snaps or match ratios: a word counts
 * as reached only from the tokens actually aligned to it, and the engine's
 * flags remain the only basis for right/wrong.
 *
 * The cursor walks the reached words from the START and stops at the first
 * word nothing aligned to, so a stray token matching a later word (a
 * lengthened vowel, a repeated sound, ambient noise decoding a vowel) never
 * makes the live reveal jump ahead: words appear one by one as the learner
 * reads them. Scoring reads the reached mask, never the cursor.
 */
export function alignTokenCursor(
  heardTokenIds: number[],
  expectedUnits: number[],
  expectedWordsPerUnit: number[],
): {
  cursorWord: number
  matchedUnits: number
  confidence: number
  coverage: number
  reachedEnd: boolean
  wordMatched: number[]
  wordTotal: number[]
  wordReached: boolean[]
} {
  const maxWord = expectedWordsPerUnit.length ? Math.max(0, ...expectedWordsPerUnit) : -1
  const wordTotal = new Array(Math.max(0, maxWord + 1)).fill(0)
  const wordMatched = new Array(Math.max(0, maxWord + 1)).fill(0)
  const wordReached = new Array(Math.max(0, maxWord + 1)).fill(false)
  for (let i = 0; i < expectedUnits.length; i++) {
    const w = expectedWordsPerUnit[i] ?? -1
    if (w >= 0 && expectedUnits[i] !== 1) wordTotal[w] = (wordTotal[w] || 0) + 1
  }
  const empty = () => ({
    cursorWord: -1, matchedUnits: 0, confidence: 0, coverage: 0, reachedEnd: false,
    wordMatched, wordTotal, wordReached,
  })
  if (!heardTokenIds.length || !expectedUnits.length) return empty()
  // Strip blanks/foreign; keep word bars as anchors (they may or may not be
  // present in decoded tokens, and never count as a word's own units).
  const heard = heardTokenIds.filter((id) => id === 1 || (id >= 2 && id <= 36))
  if (!heard.length) return empty()

  const n = expectedUnits.length
  const m = heard.length
  // Classic LCS table, flat Int32Array (n, m bounded by one take / one ayah).
  const W = m + 1
  const dp = new Int32Array((n + 1) * W)
  for (let i = 1; i <= n; i++) {
    const e = expectedUnits[i - 1]
    const row = i * W
    const prevRow = (i - 1) * W
    for (let j = 1; j <= m; j++) {
      const up = dp[prevRow + j]
      const left = dp[row + j - 1]
      let best = up >= left ? up : left
      if (e === heard[j - 1]) {
        const diag = dp[prevRow + j - 1] + 1
        if (diag > best) best = diag
      }
      dp[row + j] = best
    }
  }

  let matched = 0
  let i = n
  let j = m
  while (i > 0 && j > 0) {
    if (expectedUnits[i - 1] === heard[j - 1]) {
      const unitIdx = i - 1
      matched++
      if (expectedUnits[unitIdx] !== 1) {
        const w = expectedWordsPerUnit[unitIdx] ?? -1
        if (w >= 0) wordMatched[w] = (wordMatched[w] || 0) + 1
      }
      i--
      j--
    } else if (dp[(i - 1) * W + j] >= dp[i * W + j - 1]) {
      i--
    } else {
      j--
    }
  }
  // Substantial per-word evidence, not a single shared token.
  for (let w = 0; w < wordReached.length; w++) {
    const total = wordTotal[w] || 0
    const required = total <= 0 ? 1 : total <= 2 ? 1 : total <= 4 ? 2 : Math.ceil(total * 0.5)
    wordReached[w] = (wordMatched[w] || 0) >= required
  }

  // Follow-along cursor: the furthest word reached IN ORDER — every word
  // before it reached too. A stray token matching a later word (lengthened
  // vowels, repeats, noise) still marks that word in the mask above, but it
  // cannot move the cursor past the first unreached word, so the reveal stays
  // progressive: words appear one by one as the learner reads them. Scoring
  // reads the mask, never this cursor.
  let cursorWord = -1
  for (let w = 0; w <= maxWord; w++) {
    if (wordReached[w]) cursorWord = w
    else break
  }
  const lastWord = maxWord
  const reachedEnd = lastWord >= 0 && wordReached[lastWord] === true
  const nonBarExpected = expectedUnits.filter((u) => u !== 1).length
  const confidence = m ? matched / Math.max(m, 1) : 0
  const coverage = nonBarExpected ? matched / nonBarExpected : 0
  return { cursorWord, matchedUnits: matched, confidence, coverage, reachedEnd, wordMatched, wordTotal, wordReached }
}

/** Build canonical word list from ayah uthmani texts. */
export function canonicalWordsFromAyahs(ayat: Array<{ number: number; uthmani: string }>): Array<{ word: string; ayahNumber: number; wordIndex: number }> {
  const out: Array<{ word: string; ayahNumber: number; wordIndex: number }> = []
  for (const ayah of ayat) {
    const words = ayah.uthmani.trim().split(/\s+/).filter(Boolean)
    words.forEach((word, wordIndex) => out.push({ word, ayahNumber: ayah.number, wordIndex }))
  }
  return out
}

/**
 * Recitation words for one ayah as the learner actually recites it:
 *  - the embedded Bismillah presentation prefix is dropped (this edition
 *    prepends it to ayah 1 of every surah except Al-Fatiha and At-Tawbah; it
 *    is not part of that ayah's text in the Mushaf or in Quran Lab's
 *    reference units);
 *  - Quranic annotation signs (pause marks) attach to the word they govern,
 *    so the recitable word list matches `model.reference` word-for-word.
 * The stored canonical text is never modified.
 */
export function recitationWordsFromTokens(tokens: string[], ayahNumber = 0): Array<{ word: string; ayahNumber: number; wordIndex: number }> {
  const display = quranDisplayWords(tokens.join(" "))
  const out: Array<{ word: string; ayahNumber: number; wordIndex: number }> = []
  for (const w of display) {
    if (!w.arabic) continue // annotation-only tokens are never recited as words
    out.push({ word: w.text, ayahNumber, wordIndex: out.length })
  }
  return out
}

export function recitationWordsFromAyahs(ayat: Array<{ number: number; uthmani: string }>): Array<{ word: string; ayahNumber: number; wordIndex: number }> {
  const out: Array<{ word: string; ayahNumber: number; wordIndex: number }> = []
  for (const ayah of ayat) {
    const rest = splitBismillah(ayah.uthmani).rest
    for (const w of recitationWordsFromTokens([rest], ayah.number)) out.push({ ...w, wordIndex: out.length })
  }
  return out
}

export type EngineWordVerdict = "correct" | "wrong" | "skipped" | "unjudged"

export type EngineScore = {
  verdicts: EngineWordVerdict[]
  correct: number
  wrong: number
  skipped: number
  /** Fraction of the ayah's words correct (reached and unflagged). */
  score: number
  passed: boolean
}

/**
 * Verdicts and pass rule for one whole take, built ONLY on the calibrated
 * engine's flags and positional reach (never on decoded-text/token diffs):
 *  - skipped — the word was not reached (positional only), whatever the flags;
 *  - wrong   — reached and the calibrated engine flagged this word;
 *  - correct — reached and not flagged.
 * Pass mark: 80% of the ayah's words correct AND the last word correct
 * (reached and unflagged), so an ayah omitted at the end can never pass on
 * partial-credit arithmetic. There is no fixed "different passage" cut.
 */
export function scoreEngineTake(opts: {
  wordCount: number
  flaggedWords: Set<number>
  /** Per-word positional reach (true = recitation reached this word). */
  reached: boolean[]
  passMark?: number
}): EngineScore {
  const { wordCount, flaggedWords, reached, passMark = 0.8 } = opts
  const verdicts: EngineWordVerdict[] = []
  let correct = 0
  let wrong = 0
  let skipped = 0
  for (let i = 0; i < wordCount; i++) {
    if (!reached[i]) {
      verdicts.push("skipped")
      skipped++
    } else if (flaggedWords.has(i)) {
      verdicts.push("wrong")
      wrong++
    } else {
      verdicts.push("correct")
      correct++
    }
  }
  const score = wordCount > 0 ? correct / wordCount : 0
  const lastCorrect = wordCount > 0 && verdicts[wordCount - 1] === "correct"
  return { verdicts, correct, wrong, skipped, score, passed: wordCount > 0 && score >= passMark && lastCorrect }
}
