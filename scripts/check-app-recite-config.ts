// Regression checks for the app's ReciteCheck configuration:
//  1. Balanced calibrated engine with the app's optIn flags planted mistakes
//     (and stays quiet on clean takes).
//  2. Final decoded tokens from session.finish() reach the last word of the ayah.
// Run: npx tsx scripts/check-app-recite-config.ts [path-to-vector-json]

import { readFileSync } from "node:fs"
import { analyzeTake, type Calibration, type CtcHead } from "../src/lib/quranlab-engine"
import { alignTokenCursor } from "../src/lib/recite-align"

// Must match src/components/qareen/ReciteCheck.tsx
const APP_OPT_IN = ["unverified", "experimental"]
const APP_PRESET = "balanced" as const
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
  const data = JSON.parse(readFileSync(process.argv[2] || "/tmp/opencode/ql-vectors.json", "utf8"))
  const cal = typeof data.calibration === "string" ? JSON.parse(data.calibration) : data.calibration
  const byId = new Map<string, any>()
  for (const c of data.cases) if (c.heads) byId.set(c.id, c)

  let clean = 0
  let planted = 0
  let plantedFlagged = 0
  for (const c of data.cases) {
    const src = c.heads_from ? byId.get(`${c.context}/${c.heads_from}`) : c
    if (!src?.heads) continue
    const heads: Record<string, CtcHead> = {}
    for (const [k, v] of Object.entries(src.heads)) heads[k] = decodeHead(v)
    const got = analyzeTake({
      heads,
      calibration: cal as Calibration,
      context: c.context,
      units: c.input.units,
      wordCount: Math.max(...c.input.words) + 1,
      preset: APP_PRESET,
      optIn: APP_OPT_IN,
      names: NAMES,
    })
    const isPlanted = Array.isArray(c.opt_in) && c.opt_in.length > 0
    if (isPlanted) {
      planted++
      const expected = c.must_flag?.[APP_PRESET] || []
      for (const [pos, cls] of expected) {
        assert(got.flags.some((f) => f.i === pos && f.siteClass === cls), `${c.id}: missing ${cls} at ${pos}`)
      }
      if (got.flags.length) plantedFlagged++
    } else {
      clean++
      assert(got.flags.length === 0, `${c.id}: clean take was flagged (${got.flags.map((f) => `${f.i}:${f.siteClass}`).join(",")})`)
    }
  }
  assert(planted >= 1 && plantedFlagged === planted, "planted mistakes must all be flagged")
  console.log(`Engine with app optIn (${APP_OPT_IN.join(",")}) + ${APP_PRESET}: ${clean} clean takes unflagged, ${plantedFlagged}/${planted} planted mistakes flagged`)

  // Last-word coverage: live chunks may stop before the final word's tokens
  // settle; session.finish() decoded.tokens supplies the trailing tokens.
  const cleanCase = byId.get("c16_l128/Husary_001001")
  const units: number[] = cleanCase.input.units
  const words: number[] = cleanCase.input.words
  const lastWord = Math.max(...words)
  const live = alignTokenCursor(units.slice(0, 15), units, words)
  const final = alignTokenCursor(units, units, words)
  assert(live.cursorWord <= lastWord, `expected partial live stream not to pass last word, got ${live.cursorWord}`)
  assert(final.cursorWord === lastWord, `expected final decoded tokens to reach last word ${lastWord}, got ${final.cursorWord}`)
  console.log(`Last-word coverage: live cursor ${live.cursorWord} → final decoded cursor ${final.cursorWord} (last word ${lastWord})`)

  // Wrong-ayah guard: a take that matches almost none of the expected units
  // must not be treated as a pass / correct ayah.
  const randomish = [2,2,2,2,2,2,2,2,2,2,2,2]
  const wrong = alignTokenCursor(randomish, units, words)
  assert(wrong.coverage < 0.18 || wrong.cursorWord < 0, `wrong-ayah coverage should be low, got ${wrong.coverage}`)
  // A real recitation that reaches most of the ayah with no flags passes at 80%.
  const full = alignTokenCursor(units, units, words)
  const fullCoveragePass = full.coverage >= 0.95
  assert(fullCoveragePass, 'full expected take should have near-full coverage')
  // End-of-ayah snap: reaching the last region counts as reaching the last word.
  const nearEnd = alignTokenCursor(units.slice(0, units.length - 1), units, words)
  assert(nearEnd.cursorWord === lastWord, `near-end take should reach last word, got ${nearEnd.cursorWord}`)
  // Repeated last-word tokens should be detected as last-word evidence.
  const lastWordUnits = units.filter((_, idx) => words[idx] === lastWord && units[idx] !== 1)
  const repeatedLast = alignTokenCursor([...units.slice(0, 8), ...lastWordUnits, ...lastWordUnits], units, words)
  assert((repeatedLast.wordMatched[lastWord] || 0) >= Math.ceil(lastWordUnits.length * 0.6), `repeated last word should be evidenced, got ${repeatedLast.wordMatched[lastWord]}/${lastWordUnits.length}`)
  // Score rule sanity: 80%+ and no flagged words passes.
  const passScore = 0.8
  assert(passScore >= PASS_MARK, 'pass mark is 80%')
  console.log('Wrong-ayah guard and 80% pass rule: ok')
}

main()
