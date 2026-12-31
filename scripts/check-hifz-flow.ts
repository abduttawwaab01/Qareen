// Pure-logic regression checks for the 8-step Hifz flow helpers.
// Run: npx tsx scripts/check-hifz-flow.ts

import {
  HIFZ_STEPS,
  HIDE_PERCENTS,
  REPEAT_DEFAULT,
  REPEAT_MAX,
  REPEAT_MIN,
  firstArabicLetter,
  hiddenWordIndices,
  stripArabicMarks,
  wordKey,
} from "../src/lib/hifz-drills"

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`)
}

// The session must expose exactly these eight steps, in this order, with
// Grading as the final step (scheduled review is shown after grading).
const ids = HIFZ_STEPS.map((s) => s.id)
assert(
  JSON.stringify(ids) === JSON.stringify([
    "listen", "read", "repeat", "hide", "recall", "pick", "read-check", "grade",
  ]),
  `unexpected step order: ${ids.join(", ")}`,
)
assert(HIFZ_STEPS.length === 8, "there must be 8 steps")
assert(HIFZ_STEPS[2].label === "Listen & repeat", "step 3 must be Listen & repeat")
assert(HIFZ_STEPS[3].label === "Hide words", "step 4 must be Hide words")
assert(HIFZ_STEPS[4].label === "Recall", "step 5 must be Recall")
assert(HIFZ_STEPS[5].label === "Pick the right words", "step 6 must be Pick the right words")
assert(HIFZ_STEPS[6].label === "Read & check", "step 7 must be Read & check")
assert(HIFZ_STEPS[7].label === "Grading", "step 8 must be Grading")
assert(HIFZ_STEPS.every((s) => s.hint.trim().length > 0), "every step needs a hint")

// Listen & repeat stays adjustable 1–10 with a default of 3 (not locked at 3).
assert(REPEAT_MIN === 1 && REPEAT_MAX === 10, "repeats slider range must be 1–10")
assert(REPEAT_DEFAULT === 3, "repeats default must be 3")
assert(REPEAT_DEFAULT >= REPEAT_MIN && REPEAT_DEFAULT <= REPEAT_MAX, "default within range")

// Hide percentages: 25 / 50 / 75 / 100, deterministic alternating selection.
assert(JSON.stringify(HIDE_PERCENTS) === JSON.stringify([25, 50, 75, 100]), "hide percentages")
assert(JSON.stringify(hiddenWordIndices(5, 25)) === JSON.stringify([0]), "25% of 5 hides word 0")
assert(JSON.stringify(hiddenWordIndices(5, 50)) === JSON.stringify([0, 2, 4]), "50% of 5 hides 0,2,4")
assert(JSON.stringify(hiddenWordIndices(5, 75)) === JSON.stringify([0, 1, 2, 4]), "75% of 5 hides 0,2,4,1")
assert(JSON.stringify(hiddenWordIndices(5, 100)) === JSON.stringify([0, 1, 2, 3, 4]), "100% hides every word")
assert(hiddenWordIndices(5, 0).length === 0, "0% hides nothing")
assert(hiddenWordIndices(0, 100).length === 0, "empty ayah hides nothing")
assert(hiddenWordIndices(-3, 50).length === 0, "negative length hides nothing")
assert(hiddenWordIndices(5, 250).length === 5, "percent clamps at 100")

for (const total of [1, 2, 3, 7, 18, 34]) {
  const a = hiddenWordIndices(total, 25)
  const b = hiddenWordIndices(total, 50)
  const c = hiddenWordIndices(total, 75)
  const d = hiddenWordIndices(total, 100)
  assert(d.length === total, `100% must hide all ${total} words`)
  assert(a.every((i) => b.includes(i)), `25% must be a subset of 50% (n=${total})`)
  assert(b.every((i) => c.includes(i)), `50% must be a subset of 75% (n=${total})`)
  assert(c.every((i) => d.includes(i)), `75% must be a subset of 100% (n=${total})`)
  assert(JSON.stringify(hiddenWordIndices(total, 50)) === JSON.stringify(b), "selection must be deterministic")
  assert(new Set(d).size === total, "no duplicate hidden indices")
  assert(b.every((i) => i >= 0 && i < total), "indices must be in range")
}

// Recall first-letter hints: strip diacritics/annotation marks, keep the base letter.
assert(stripArabicMarks("بِسْمِ") === "بسم", "diacritics stripped")
assert(firstArabicLetter("بِسْمِ") === "ب", "first letter of بسم")
assert(firstArabicLetter("ٱلْحَمْدُ") === "ٱ", "first letter keeps alef wasla")
assert(firstArabicLetter("") === "", "empty word yields empty hint")
assert(wordKey(3, 7) === "3:7", "word key is ayah:index")

console.log("Hifz 8-step order, hide percentages, first-letter hints and word keys: ok")
