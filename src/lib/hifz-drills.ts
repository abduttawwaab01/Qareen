// Pure helpers for the nine-step Hifz session (Listen → Read → Repeat → Hide
// Words → Recall → Pick the Right Words → Scrabble → Read & Check → Grading).

export const HIFZ_STEPS = [
  { id: 'listen', label: 'Listen', hint: 'Play the ayah and listen attentively.' },
  { id: 'read', label: 'Read', hint: 'Read it aloud with the ayah in front of you.' },
  { id: 'repeat', label: 'Listen & repeat', hint: 'Loop the audio and repeat along each time.' },
  { id: 'hide', label: 'Hide words', hint: 'Hide words gradually and recite the rest from memory.' },
  { id: 'recall', label: 'Recall', hint: 'First-letter hints — tap each word to reveal it.' },
  { id: 'pick', label: 'Pick the right words', hint: 'Choose the missing word in each blank.' },
  { id: 'scrabble', label: 'Scrabble', hint: 'Tap the scrambled words in the correct order.' },
  { id: 'read-check', label: 'Read & check', hint: 'Recite from memory and verify with the calibrated checker.' },
  { id: 'grade', label: 'Grading', hint: 'How well did you know it? Your rating schedules the next review.' },
] as const

export type HifzStepId = (typeof HIFZ_STEPS)[number]['id']
export type HidePercent = 0 | 25 | 50 | 75 | 100
// Listen & repeat is adjustable 1–10, defaulting to 3 repetitions.
export const REPEAT_MIN = 1
export const REPEAT_MAX = 10
export const REPEAT_DEFAULT = 3
export const HIDE_PERCENTS: readonly HidePercent[] = [25, 50, 75, 100] as const

/**
 * Deterministic hidden-word selection: alternating even indices then odd
 * indices, so neighbouring words are not all hidden together. The same
 * percentage therefore hides the same words on every render and device.
 */
export function hiddenWordIndices(total: number, percent: number): number[] {
  if (!Number.isFinite(total) || total <= 0) return []
  const pct = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0))
  if (pct <= 0) return []
  const count = Math.max(0, Math.min(total, Math.round((total * pct) / 100)))
  const order: number[] = []
  for (let i = 0; i < total; i += 2) order.push(i)
  for (let i = 1; i < total; i += 2) order.push(i)
  return order.slice(0, count).sort((a, b) => a - b)
}

/** Strip Qur'anic diacritics/annotation marks so a hint shows the base letter. */
export function stripArabicMarks(word: string): string {
  return word.replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200C-\u200F]/g, '').trim()
}

/** First written Arabic letter of a word, used for the Recall hint. */
export function firstArabicLetter(word: string): string {
  const clean = stripArabicMarks(word)
  const chars = Array.from(clean || word)
  return chars[0] ?? ''
}

export function wordKey(ayahNumber: number, index: number): string {
  return `${ayahNumber}:${index}`
}

/** Stable 32-bit hash of a string, used to seed deterministic word scrambles. */
export function hashText(value: string): number {
  let h = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Deterministic scramble of word positions. Returns `choices`: an array of
 * original word indices in the order they are shown in the word bank, plus
 * `correctOrder`: for each original position, the index in `choices` that must
 * be tapped. Every position is unique, so repeated words still work correctly.
 */
export function scrambleWordOrder(wordCount: number, seed: number): { choices: number[]; correctOrder: number[] } {
  if (!Number.isInteger(wordCount) || wordCount <= 0) return { choices: [], correctOrder: [] }
  const choices = Array.from({ length: wordCount }, (_, i) => i)
  let s = (seed >>> 0) || 1
  for (let i = choices.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    const j = s % (i + 1)
    ;[choices[i], choices[j]] = [choices[j], choices[i]]
  }
  // Keep at least the first and last positions different when possible so a
  // scramble of 2+ words is never already in the original order.
  if (wordCount > 1 && choices.every((v, i) => v === i)) {
    const a = 0
    let b = 1
    if (wordCount > 2) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      b = 1 + (s % (wordCount - 1))
    }
    ;[choices[a], choices[b]] = [choices[b], choices[a]]
  }
  const correctOrder = new Array<number>(wordCount)
  choices.forEach((originalIndex, choiceIndex) => {
    correctOrder[originalIndex] = choiceIndex
  })
  return { choices, correctOrder }
}

export type ScrabbleResult = { correct: number; total: number; passed: boolean }
