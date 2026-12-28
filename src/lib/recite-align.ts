import { normalizeForRecitation, wordSimilarity } from "./recite-check"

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
 * expected unit sequence from `model.reference.units()`. Returns the index of the
 * last expected WORD (0-based) that has been reached.
 *
 * This is POSITION TRACKING only (no correctness judgement). It tolerates
 * missing/extra tokens and never moves backward.
 */
export function alignTokenCursor(
  heardTokenIds: number[],
  expectedUnits: number[],
  expectedWordsPerUnit: number[],
): { cursorWord: number; matchedUnits: number; confidence: number; coverage: number; reachedEnd: boolean; wordMatched: number[]; wordTotal: number[] } {
  const maxWord = expectedWordsPerUnit.length ? Math.max(0, ...expectedWordsPerUnit) : -1
  const wordTotal = new Array(Math.max(0, maxWord + 1)).fill(0)
  const wordMatched = new Array(Math.max(0, maxWord + 1)).fill(0)
  for (let i = 0; i < expectedUnits.length; i++) {
    const w = expectedWordsPerUnit[i] ?? -1
    if (w >= 0 && expectedUnits[i] !== 1) wordTotal[w] = (wordTotal[w] || 0) + 1
  }
  if (!heardTokenIds.length || !expectedUnits.length) {
    return { cursorWord: -1, matchedUnits: 0, confidence: 0, coverage: 0, reachedEnd: false, wordMatched, wordTotal }
  }
  // Strip blanks/foreign, keep word bars as anchors.
  const heard = heardTokenIds.filter((id) => id === 1 || (id >= 2 && id <= 36))
  if (!heard.length) return { cursorWord: -1, matchedUnits: 0, confidence: 0, coverage: 0, reachedEnd: false, wordMatched, wordTotal }

  const n = expectedUnits.length
  const m = heard.length
  // Monotonic pointer scan with local lookahead. Tolerates CTC insertions/
  // deletions and occasional missing word bars, but does NOT jump to random
  // matches (lookahead is small). This is POSITION TRACKING only.
  let ei = 0
  let matched = 0
  let lastMatchedExpected = -1
  for (let hi = 0; hi < m && ei < n; hi++) {
    const h = heard[hi]
    if (expectedUnits[ei] === h) {
      matched++; lastMatchedExpected = ei
      const w = expectedWordsPerUnit[ei] ?? -1
      if (w >= 0 && expectedUnits[ei] !== 1) wordMatched[w] = (wordMatched[w] || 0) + 1
      ei++; continue
    }
    let found = -1
    const maxLook = Math.min(n - ei, 8)
    for (let k = 1; k < maxLook; k++) {
      if (expectedUnits[ei + k] === h) { found = ei + k; break }
    }
    if (found >= 0) {
      matched++
      lastMatchedExpected = found
      const w = expectedWordsPerUnit[found] ?? -1
      if (w >= 0 && expectedUnits[found] !== 1) wordMatched[w] = (wordMatched[w] || 0) + 1
      ei = found + 1
      continue
    }
    // extra heard token: ignore
  }

  let cursorWord = -1
  if (lastMatchedExpected >= 0) {
    cursorWord = expectedWordsPerUnit[Math.min(lastMatchedExpected, expectedWordsPerUnit.length - 1)] ?? -1
    if (expectedUnits[lastMatchedExpected] === 1) {
      cursorWord = Math.max(cursorWord, Math.min((expectedWordsPerUnit[lastMatchedExpected] ?? 0), Math.max(0, ...expectedWordsPerUnit)))
    }
    // If we matched into the final expected word's region, snap to the final
    // word so a trailing consonant/vowel at the end is not left amber.
    const lastWord = Math.max(0, ...expectedWordsPerUnit)
    const lastWordStart = expectedWordsPerUnit.findIndex((w) => w === lastWord)
    if (lastWordStart >= 0 && lastMatchedExpected >= lastWordStart) {
      const finalWordUnits = expectedUnits
        .map((u, idx) => ({ u, idx }))
        .filter((x) => expectedWordsPerUnit[x.idx] === lastWord && x.u !== 1)
      const finalMatched = finalWordUnits.filter((x) => x.idx <= lastMatchedExpected).length
      if (finalWordUnits.length === 0 || finalMatched >= Math.max(1, Math.ceil(finalWordUnits.length * 0.5))) {
        cursorWord = lastWord
      }
    }
  }
  const nonBarExpected = expectedUnits.filter((u) => u !== 1).length
  const confidence = m ? matched / Math.max(m, 1) : 0
  const coverage = nonBarExpected ? matched / nonBarExpected : 0
  let reachedEnd = lastMatchedExpected >= 0 && (lastMatchedExpected >= n - 2 || coverage >= 0.92)
  if (reachedEnd) {
    const lastWord = Math.max(0, ...expectedWordsPerUnit)
    cursorWord = Math.max(cursorWord, lastWord)
  }

  // Per-word evidence pass for the LAST word only, and only when we are
  // already near the end of the ayah. This prevents the final word from
  // staying amber when its tokens were actually heard/repeated, without
  // falsely marking it reached from a prefix that happens to share tokens.
  const lastWordIdx = maxWord
  const nearEndWindow = coverage >= 0.75 || (lastMatchedExpected >= 0 && lastMatchedExpected >= n - Math.max(6, Math.floor(n * 0.25)))
  if (lastWordIdx >= 0 && nearEndWindow) {
    const seq: number[] = []
    for (let i = 0; i < expectedUnits.length; i++) {
      if ((expectedWordsPerUnit[i] ?? -1) === lastWordIdx && expectedUnits[i] !== 1) seq.push(expectedUnits[i])
    }
    if (seq.length) {
      let best = 0
      for (let start = 0; start < heard.length; start++) {
        if (heard[start] !== seq[0]) continue
        let si = 0
        let hi = start
        let local = 0
        while (hi < heard.length && si < seq.length) {
          if (heard[hi] === seq[si]) { local++; si++; hi++; continue }
          let foundH = -1
          for (let k = 1; k <= 2 && hi + k < heard.length; k++) { if (heard[hi + k] === seq[si]) { foundH = hi + k; break } }
          if (foundH >= 0) { hi = foundH; continue }
          let foundS = -1
          for (let k = 1; k <= 2 && si + k < seq.length; k++) { if (heard[hi] === seq[si + k]) { foundS = si + k; break } }
          if (foundS >= 0) { si = foundS; continue }
          hi++
        }
        if (local > best) best = local
        if (best === seq.length) break
      }
      if (best > (wordMatched[lastWordIdx] || 0)) wordMatched[lastWordIdx] = best
      const total = wordTotal[lastWordIdx] || 0
      const matchedLast = wordMatched[lastWordIdx] || 0
      if (total > 0 && matchedLast / total >= 0.5) {
        reachedEnd = true
        cursorWord = Math.max(cursorWord, lastWordIdx)
      }
    }
  }

  return { cursorWord, matchedUnits: matched, confidence, coverage, reachedEnd, wordMatched, wordTotal }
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
