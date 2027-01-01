// Pure-logic regression checks for the 9-step Hifz flow helpers.
// Run: npx tsx scripts/check-hifz-flow.ts

import {
  HIFZ_STEPS,
  HIDE_PERCENTS,
  REPEAT_DEFAULT,
  REPEAT_MAX,
  REPEAT_MIN,
  firstArabicLetter,
  hiddenWordIndices,
  scrambleWordOrder,
  stripArabicMarks,
  wordKey,
} from "../src/lib/hifz-drills"
import { QUIZ_EXERCISES, MIXED_KINDS } from "../src/lib/exercise-catalog"
import { formatReadingTime, isSurahComplete, mergeSeenAyahs, parseSeenAyahs } from "../src/lib/reading-progress"
import { inferAdMediaKind, isSafeAdMediaUrl, resolveAdMedia } from "../src/lib/ad-media"
import { postMediaUrl } from "../src/lib/media-url"
import { DEFAULT_POST_STYLE, isDefaultPostStyle, normalizePostStyle, sanitizePostStyle } from "../src/lib/community-style"

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`)
}

// The session must expose exactly these nine steps, in this order, with
// Scrabble before Read & check and Grading as the final step.
const ids = HIFZ_STEPS.map((s) => s.id)
assert(
  JSON.stringify(ids) === JSON.stringify([
    "listen", "read", "repeat", "hide", "recall", "pick", "scrabble", "read-check", "grade",
  ]),
  `unexpected step order: ${ids.join(", ")}`,
)
assert(HIFZ_STEPS.length === 9, "there must be 9 steps")
assert(HIFZ_STEPS[5].label === "Pick the right words", "step 6 must be Pick the right words")
assert(HIFZ_STEPS[6].label === "Scrabble", "step 7 must be Scrabble")
assert(HIFZ_STEPS[7].label === "Read & check", "step 8 must be Read & check")
assert(HIFZ_STEPS[8].label === "Grading", "step 9 must be Grading")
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

// Scrabble scramble: unique positions, deterministic, never already solved,
// and correctOrder reconstructs every word (including repeated words).
for (const n of [1, 2, 3, 8, 15]) {
  const words = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? "word" : `word${i}`))
  const a = scrambleWordOrder(n, 12345)
  const b = scrambleWordOrder(n, 12345)
  assert(JSON.stringify(a) === JSON.stringify(b), `scramble deterministic n=${n}`)
  assert(a.choices.length === n && new Set(a.choices).size === n, `unique choices n=${n}`)
  assert(a.correctOrder.length === n && new Set(a.correctOrder).size === n, `correctOrder is a permutation n=${n}`)
  for (let i = 0; i < n; i += 1) assert(a.choices[a.correctOrder[i]] === i, `correct order maps original ${i}`)
  if (n > 1) assert(!a.choices.every((v, i) => v === i), `scramble must differ from original order n=${n}`)
}
// Reconstructing duplicate words by original position still works.
const dupScramble = scrambleWordOrder(4, 99)
const dupWords = ["قال", "قال", "قال", "قال"]
const rebuilt = dupScramble.correctOrder.map((ci) => dupWords[dupScramble.choices[ci]])
assert(JSON.stringify(rebuilt) === JSON.stringify(dupWords), "duplicate words preserved through scramble")

// Quiz/Hifz correlation: every interactive Hifz drill has a Quiz counterpart,
// and Mixed practice includes every scorable Quiz kind.
const exerciseStepIds = ["listen", "repeat", "hide", "recall", "pick", "scrabble", "read-check"]
for (const stepId of exerciseStepIds) {
  assert(QUIZ_EXERCISES.some((e) => e.hifzSteps.includes(stepId)), `Hifz step ${stepId} has a Quiz counterpart`)
}
for (const kind of ["scrabble", "hideWords", "recall", "missingWord", "reciteAyah", "listening", "tajweed", "continuePassage", "arrangeAyat"]) {
  assert(MIXED_KINDS.includes(kind as never), `Mixed practice includes ${kind}`)
}
assert(new Set(MIXED_KINDS).size === QUIZ_EXERCISES.filter((e) => e.mixed).length, "Mixed kinds are unique")
assert(new Set(QUIZ_EXERCISES.map((e) => e.key)).size === QUIZ_EXERCISES.length, "Exercise catalog keys are unique")
for (const e of QUIZ_EXERCISES) assert(e.label.trim().length > 0 && e.desc.trim().length > 0, `catalog copy for ${e.key}`)

// Reading progress helpers: merge, completion and time formatting.
assert(JSON.stringify(mergeSeenAyahs([1, 2], [2, 3, 99], 5)) === JSON.stringify([1, 2, 3]), "seen ayahs merge and ignore invalid")
assert(JSON.stringify(parseSeenAyahs("[1, 2, 3]")) === JSON.stringify([1, 2, 3]), "parse seen ayahs")
assert(!isSurahComplete([1, 2], 3), "incomplete surah")
assert(isSurahComplete([3, 2, 1], 3), "complete surah regardless of order")
assert(formatReadingTime(75) === "1m 15s" && formatReadingTime(3725) === "1h 2m", "reading time formatting")

// Sponsored ad media: any http(s) image/video URL is allowed, explicit type
// wins over extension inference, and legacy imageUrl still resolves.
assert(isSafeAdMediaUrl("https://cdn.example.com/stream?id=1&x=2"), "https media url")
assert(isSafeAdMediaUrl("http://example.com/a.jpg"), "http media url")
assert(isSafeAdMediaUrl("/api/community/posts/x/media"), "same-origin media path")
assert(!isSafeAdMediaUrl("javascript:alert(1)") && !isSafeAdMediaUrl("//evil.example/x.mp4") && !isSafeAdMediaUrl("data:image/png;base64,xx"), "unsafe media urls rejected")
assert(inferAdMediaKind("https://x.test/clip.mp4?download=1") === "video", "mp4 inferred video")
assert(inferAdMediaKind("https://x.test/stream?id=42") === "image", "extensionless defaults image")
assert(resolveAdMedia({ mediaUrl: "https://x.test/stream?id=42", mediaType: "video" }).kind === "video", "explicit video type wins")
assert(resolveAdMedia({ imageUrl: "https://x.test/legacy.png" }).url === "https://x.test/legacy.png", "legacy imageUrl fallback")
assert(resolveAdMedia({ mediaUrl: "https://x.test/clip.mp4", imageUrl: "https://x.test/old.png", mediaType: "image" }).kind === "image", "explicit image type overrides extension")
assert(postMediaUrl("p1", "m2") === "/api/community/posts/p1/media?v=m2", "shared post media URL")

// Community text styling: preset keys only, unknown fields dropped, default omitted.
assert(sanitizePostStyle({ ...DEFAULT_POST_STYLE }) === null, "default style is omitted")
const styled = sanitizePostStyle({ textColor: "rose", background: "sunset", font: "amiri", align: "center", evil: "x" })
assert(styled?.textColor === "rose" && styled?.background === "sunset" && styled?.font === "amiri" && styled?.align === "center", "valid style accepted")
assert(styled && !("evil" in styled), "unknown style keys dropped")
assert(sanitizePostStyle({ textColor: "black", background: "url(javascript:alert(1))", font: "Comic" }) === null, "invalid style falls back to default")
assert(isDefaultPostStyle(normalizePostStyle({ textColor: "nope" })), "normalize invalid fields to defaults")

console.log("Hifz 9-step order, Scrabble, exercise correlation, reading, ads, media & community style helpers: ok")
