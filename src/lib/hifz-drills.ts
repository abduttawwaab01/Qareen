// Pure helpers for the eight-step Hifz session (Listen → Read → Repeat → Hide
// Words → Recall → Pick the Right Words → Read & Check → Grading).

export const HIFZ_STEPS = [
  { id: 'listen', label: 'Listen', hint: 'Play the ayah and listen attentively.' },
  { id: 'read', label: 'Read', hint: 'Read it aloud with the ayah in front of you.' },
  { id: 'repeat', label: 'Listen & repeat', hint: 'Loop the audio and repeat along each time.' },
  { id: 'hide', label: 'Hide words', hint: 'Hide words gradually and recite the rest from memory.' },
  { id: 'recall', label: 'Recall', hint: 'First-letter hints — tap each word to reveal it.' },
  { id: 'pick', label: 'Pick the right words', hint: 'Choose the missing word in each blank.' },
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
