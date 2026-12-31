// Regression checks for the app's ReciteCheck configuration:
//  1. Strict calibrated engine with the app's opt-in flags matches every vector
//     case's site flags and per-word readout (clean takes unflagged, planted /
//     mutated mistakes flagged), using the same site preset / word preset /
//     opt-in settings as ReciteCheck.
//  2. Position tracking (LCS token alignment) marks the right per-word reached
//     mask, with no end/coverage snaps: partial takes do not reach the last
//     word, and a skipped middle word stays unreached.
//  3. scoreEngineTake verdict/pass rule: 80% correct AND last word correct;
//     skipped is positional, wrong is engine-flag only.
// Run: npx tsx scripts/check-app-recite-config.ts [path-to-vector-json]

import { readFileSync } from "node:fs"
import { analyzeTake, ctcForwardLL, FastCtcScorer, type Calibration, type CtcHead } from "../src/lib/quranlab-engine"
import { alignTokenCursor, scoreEngineTake } from "../src/lib/recite-align"

// Must match src/components/qareen/ReciteCheck.tsx
const APP_OPT_IN: string[] = []
const APP_PRESET = "strict" as const
const APP_WORD_PRESET = "strict" as const
const PASS_MARK = 0.8
const NAMES = ["<blk>", "|", "ء", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي", "ں", "a", "i", "u", "aa", "ii", "uu", "<foreign>"]

function decodeHead(h: any): CtcHead {
  const buf = Buffer.from(h.float32le_base64, "base64")
  const values = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)
  return { frames: h.frames, classes: h.classes, values }
}

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`)
}

function main() {
  const data = JSON.parse(readFileSync(process.argv[2] || "/tmp/opencode/ql-vectors-live.json", "utf8"))
  const cal = typeof data.calibration === "string" ? JSON.parse(data.calibration) : data.calibration
  const byId = new Map<string, any>()
  for (const c of data.cases) if (c.heads) byId.set(c.id, c)

  let clean = 0
  let flaggedCases = 0
  let wordFlaggedCases = 0
  for (const c of data.cases) {
    // Calibration-change probes test modified calibrations / opt-in lists and
    // are covered by check-quranlab-vectors.ts; the app runs the loaded
    // calibration with its own strict preset and opt-in list.
    if (Object.keys(c.calibration_changes || {}).length) continue
    const src = c.heads_from ? byId.get(c.heads_from) ?? byId.get(`${c.context}/${c.heads_from}`) : c
    if (!src?.heads) continue
    const heads: Record<string, CtcHead> = {}
    for (const [k, v] of Object.entries(src.heads)) heads[k] = decodeHead(v)
    const wordCount = c.input.words && Array.isArray(c.input.words)
      ? Math.max(...c.input.words) + 1
      : 1
    const got = analyzeTake({
      heads,
      calibration: cal as Calibration,
      context: c.context,
      units: c.input.units,
      wordCount,
      preset: APP_PRESET,
      wordPreset: APP_WORD_PRESET,
      optIn: APP_OPT_IN,
      names: NAMES,
    })
    const expected = ((c.must_flag && c.must_flag[APP_PRESET]) || []) as Array<[number, string]>
    const siteFlags = got.flags.map((f) => `${f.i}:${f.siteClass}`).sort()
    const expectedFlags = expected.map(([i, cls]) => `${i}:${cls}`).sort()
    assert(
      JSON.stringify(siteFlags) === JSON.stringify(expectedFlags),
      `${c.id}: site flags [${siteFlags}] != expected [${expectedFlags}]`,
    )
    if (expected.length) flaggedCases++
    else {
      clean++
      assert(got.flags.length === 0, `${c.id}: clean take was flagged`)
      assert(got.words.every((w) => !w.flagged), `${c.id}: clean take word was flagged`)
    }

    if (Array.isArray(c.words) && c.words.length) {
      for (const ref of c.words) {
        const mine = got.words[ref.word]
        assert(!!mine, `${c.id}: missing word readout ${ref.word}`)
        const refFlag = ref.flagged?.[APP_WORD_PRESET]
        const expectedFlag = Array.isArray(refFlag) ? refFlag.length > 0 : !!refFlag
        assert(mine.flagged === expectedFlag, `${c.id}: word ${ref.word} flag ${mine.flagged} != ${expectedFlag}`)
        if (expectedFlag) wordFlaggedCases++
      }
    }
  }
  const hasWordBlock = Object.values(cal.contexts).some((ctx: any) => !!ctx?.word)
  assert(flaggedCases > 0, "vector file must contain flagged cases")
  assert(!hasWordBlock || wordFlaggedCases > 0, "vector file with a word block must contain flagged word readouts")
  console.log(
    `Engine with app optIn (${APP_OPT_IN.join(",")}) + site ${APP_PRESET} / word ${APP_WORD_PRESET}: ` +
    `${clean} clean cases unflagged, ${flaggedCases} flagged cases match, ${wordFlaggedCases} flagged word readouts match`,
  )

  // Position tracking: final decoded tokens reach every word / the last word.
  const cleanCase = [...byId.values()].find((c) => c.input?.units?.length && c.input?.words?.length && c.must_flag?.[APP_PRESET]?.length === 0 && !c.heads_from)
  assert(!!cleanCase, "expected a clean vector case")
  const units: number[] = cleanCase.input.units
  const words: number[] = cleanCase.input.words
  const lastWord = Math.max(...words)
  const full = alignTokenCursor(units, units, words)
  assert(full.cursorWord === lastWord, `full take cursor ${full.cursorWord} != last ${lastWord}`)
  assert(full.reachedEnd, "full take must reach the end")
  assert(full.wordReached.every(Boolean), "full take must reach every word")

  const lastWordStart = words.findIndex((w) => w === lastWord)
  const partial = alignTokenCursor(units.slice(0, lastWordStart), units, words)
  assert(partial.cursorWord < lastWord, `partial take must not reach last word (got ${partial.cursorWord})`)
  assert(partial.wordReached[lastWord] === false, "partial take must leave last word unreached")
  assert(!partial.reachedEnd, "partial take must not reach the end")

  // A skipped middle word stays unreached even though later words are reached.
  const firstWord = Math.min(...words)
  const middleWord = Math.min(lastWord, firstWord + 1)
  assert(middleWord > firstWord && middleWord < lastWord, "clean case needs a middle word")
  const heardWithoutMiddle = units.filter((_, idx) => !(words[idx] === middleWord && units[idx] !== 1))
  const skipped = alignTokenCursor(heardWithoutMiddle, units, words)
  assert(skipped.wordReached[middleWord] === false, `skipped word ${middleWord} must stay unreached`)
  assert(skipped.wordReached[lastWord] === true, "words after a skipped middle word should still be reached")
  assert(skipped.cursorWord === middleWord - 1, `follow-along cursor stops at the skipped word, got ${skipped.cursorWord}`)

  // Regression (live follow-along reveal): a stray token matching a LATER
  // word's unit — a lengthened vowel repeated, ambient noise decoding a
  // vowel — must not make the reveal jump to the end. The cursor only
  // advances over words reached in order, so words keep appearing one by one
  // while the learner recites; the reached mask stays honest about the match.
  const middleTokens = new Set<number>()
  for (let idx = 0; idx < units.length; idx++) {
    if (words[idx] > firstWord && words[idx] < lastWord && units[idx] !== 1) middleTokens.add(units[idx])
  }
  const strayIdx = units.findIndex((_, idx) => words[idx] === lastWord && units[idx] !== 1 && !middleTokens.has(units[idx]))
  assert(strayIdx >= 0, "expected a last-word unit not used by the middle words")
  const firstWordTokens = units.filter((_, idx) => words[idx] === firstWord && units[idx] !== 1)
  const strayHeard = alignTokenCursor([...firstWordTokens, units[strayIdx]], units, words)
  assert(strayHeard.wordReached[firstWord] === true, "first word must be reached")
  assert(strayHeard.wordReached[lastWord] === false, "a single stray token must not mark a later word reached")
  assert(strayHeard.cursorWord === firstWord, `stray late token must not jump the follow-along cursor (got ${strayHeard.cursorWord})`)

  // A current word with only one of several units is not yet reached — the
  // follow-along highlight waits for substantial evidence, not the first token.
  const firstWordUnits = units.filter((_, idx) => words[idx] === firstWord && units[idx] !== 1)
  assert(firstWordUnits.length >= 3, "first word should have several units for the early-advance test")
  const oneToken = alignTokenCursor([firstWordUnits[0]], units, words)
  assert(oneToken.wordReached[firstWord] === false, "one token must not mark a multi-unit word reached")
  assert(oneToken.cursorWord === -1, `cursor must stay before first word, got ${oneToken.cursorWord}`)

  // A wrong-ayah stream must not snap to the last word.
  const randomish = [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]
  const wrong = alignTokenCursor(randomish, units, words)
  assert(!wrong.reachedEnd && !wrong.wordReached[lastWord], "wrong-ayah token stream must not reach the last word")

  // Score rule: wrong only from engine flags; skipped only from position;
  // ≥80% correct AND last word correct to pass.
  const all = (n: number) => Array.from({ length: n }, () => true)
  const withSkipped = (n: number, idx: number) => all(n).map((_, i) => i !== idx)
  const flagged = (...idx: number[]) => new Set(idx)

  const fullScore = scoreEngineTake({ wordCount: 4, flaggedWords: new Set(), reached: all(4), passMark: PASS_MARK })
  assert(fullScore.passed && fullScore.score === 1 && fullScore.correct === 4, "all words reached/unflagged must pass")

  // 6/7 = 86% with the last word omitted must NOT pass.
  const omittedLast = scoreEngineTake({ wordCount: 7, flaggedWords: new Set(), reached: withSkipped(7, 6), passMark: PASS_MARK })
  assert(Math.abs(omittedLast.score - 6 / 7) < 1e-9, "expected 6/7 score")
  assert(!omittedLast.passed, "6/7 without the last word must not pass")
  assert(omittedLast.verdicts[6] === "skipped", "omitted last word must be skipped")
  assert(omittedLast.verdicts.slice(0, 6).every((v) => v === "correct"), "reached unflagged words are correct")

  // Last word flagged → wrong, no pass.
  const lastFlagged = scoreEngineTake({ wordCount: 7, flaggedWords: flagged(6), reached: all(7), passMark: PASS_MARK })
  assert(!lastFlagged.passed && lastFlagged.verdicts[6] === "wrong", "flagged last word must fail")

  // Skipped middle word is skipped (positional), not green, even if engine also flagged it.
  const middleSkipped = scoreEngineTake({ wordCount: 7, flaggedWords: flagged(2), reached: withSkipped(7, 2), passMark: PASS_MARK })
  assert(middleSkipped.verdicts[2] === "skipped" && middleSkipped.skipped === 1, "unreached middle word must be skipped")
  assert(Math.abs(middleSkipped.score - 6 / 7) < 1e-9 && middleSkipped.passed, "6/7 with last word correct passes at the 80% rule")

  // Reached flagged word is wrong (engine flag only). 3/4 = 75% fails.
  const reachedFlagged = scoreEngineTake({ wordCount: 4, flaggedWords: flagged(1), reached: all(4), passMark: PASS_MARK })
  assert(reachedFlagged.verdicts[1] === "wrong" && reachedFlagged.wrong === 1 && !reachedFlagged.passed, "reached flagged word must be wrong")
  // A non-final flagged word with ≥80% and the last word correct still passes.
  const middleFlagged = scoreEngineTake({ wordCount: 5, flaggedWords: flagged(1), reached: all(5), passMark: PASS_MARK })
  assert(middleFlagged.verdicts[1] === "wrong" && middleFlagged.score === 0.8 && middleFlagged.passed, "4/5 with last word correct passes")

  // Exactly 80% with last word correct passes; below 80% fails.
  const at80 = scoreEngineTake({ wordCount: 5, flaggedWords: flagged(0), reached: all(5), passMark: PASS_MARK })
  assert(at80.score === 0.8 && at80.passed, "exactly 80% with last word correct must pass")
  const below = scoreEngineTake({ wordCount: 5, flaggedWords: flagged(0, 1), reached: all(5), passMark: PASS_MARK })
  assert(below.score === 0.6 && !below.passed, "60% must fail")

  // Empty word list never passes.
  const empty = scoreEngineTake({ wordCount: 0, flaggedWords: new Set(), reached: [], passMark: PASS_MARK })
  assert(!empty.passed && empty.score === 0, "empty take must not pass")

  // Fast prefix/suffix CTC scorer must be exactly equal to the full forward
  // calculation on every published take and on random edits (including
  // repeated labels, deletions, insertions and pure-prefix/suffix changes).
  for (const c of byId.values()) {
    const heads: Record<string, CtcHead> = {}
    for (const [k, v] of Object.entries(c.heads)) heads[k] = decodeHead(v)
    const path = (c.input.units as number[]).filter((u) => u !== 1)
    for (const name of ["log_probs", "inter1_log_probs"]) {
      const head = heads[name]
      if (!head) continue
      const fast = new FastCtcScorer(head, path)
      const refLL = ctcForwardLL(head, path)
      assert(Math.abs(fast.score(path) - refLL) < 1e-6, `${c.id}: fast reference LL differs`)
    }
  }
  {
    let seed = 42
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
    const C = 7, T = 22
    const values = new Float64Array(T * C)
    for (let t = 0; t < T; t++) {
      const raw = Array.from({ length: C }, () => rand() * 4 - 2)
      const max = Math.max(...raw)
      const sum = raw.reduce((a, v) => a + Math.exp(v - max), 0)
      for (let k = 0; k < C; k++) values[t * C + k] = raw[k] - max - Math.log(sum)
    }
    const head: CtcHead = { frames: T, classes: C, values }
    for (let trial = 0; trial < 80; trial++) {
      const U = 1 + Math.floor(rand() * 5)
      const ref = Array.from({ length: U }, () => Math.floor(rand() * C))
      const fast = new FastCtcScorer(head, ref)
      for (let k = 0; k < 5; k++) {
        const alt = ref.slice()
        const op = Math.floor(rand() * 3)
        const pos = Math.floor(rand() * Math.max(1, alt.length))
        if (op === 0 && alt.length) alt[Math.min(pos, alt.length - 1)] = Math.floor(rand() * C)
        else if (op === 1 && alt.length > 1) alt.splice(Math.min(pos, alt.length - 1), 1)
        else alt.splice(Math.min(pos, alt.length), 0, Math.floor(rand() * C))
        assert(Math.abs(fast.score(alt) - ctcForwardLL(head, alt)) < 1e-6, `fast CTC mismatch on random edit`)
      }
    }
  }
  console.log("Exact fast CTC prefix/suffix scorer: ok")
  console.log("Position tracking, last-word guard and 80% pass rule: ok")
}

main()
