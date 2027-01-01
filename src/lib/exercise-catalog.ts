// Single source of truth connecting every Quiz exercise with the Hifz session
// drills. Both surfaces use these keys, labels and grading rules so no type is
// silently missing from Mixed practice or from Hifz correlation.

export type QuizExerciseKey =
  | 'completeAyah' | 'nextWord' | 'nextAyah' | 'previousAyah' | 'continuePassage'
  | 'missingWord' | 'arrangeWords' | 'arrangeAyat' | 'identifySurah' | 'identifyJuz'
  | 'listening' | 'tajweed' | 'translationMatch' | 'reciteAyah' | 'dailyReview'
  | 'scrabble' | 'hideWords' | 'recall'

export type ExerciseDef = {
  key: QuizExerciseKey
  label: string
  desc: string
  /** Included when the learner chooses Mixed practice. */
  mixed: boolean
  /** Hifz step ids that this Quiz exercise mirrors. */
  hifzSteps: string[]
}

export const QUIZ_EXERCISES: ExerciseDef[] = [
  { key: 'completeAyah', label: 'Complete the ayah', desc: 'Choose how the verse continues', mixed: true, hifzSteps: [] },
  { key: 'nextWord', label: 'Choose the next word', desc: 'From the verified text', mixed: true, hifzSteps: [] },
  { key: 'nextAyah', label: 'Choose the next ayah', desc: 'Sequence recall', mixed: true, hifzSteps: [] },
  { key: 'previousAyah', label: 'Choose the previous ayah', desc: 'Backward recall', mixed: true, hifzSteps: [] },
  { key: 'continuePassage', label: 'Continue the passage', desc: 'Recall what follows a short passage', mixed: true, hifzSteps: [] },
  { key: 'missingWord', label: 'Missing word', desc: 'Fill the blank', mixed: true, hifzSteps: ['pick'] },
  { key: 'hideWords', label: 'Hidden words', desc: 'Recover a word hidden in the ayah', mixed: true, hifzSteps: ['hide'] },
  { key: 'recall', label: 'Recall hints', desc: 'Use first-letter hints to find the word', mixed: true, hifzSteps: ['recall'] },
  { key: 'arrangeWords', label: 'Arrange the words', desc: 'Restore the word order (an exercise, not the muṣḥaf)', mixed: true, hifzSteps: [] },
  { key: 'scrabble', label: 'Scrabble', desc: 'Tap scrambled words into the correct order', mixed: true, hifzSteps: ['scrabble'] },
  { key: 'arrangeAyat', label: 'Arrange the ayat', desc: 'Restore the verse order', mixed: true, hifzSteps: [] },
  { key: 'identifySurah', label: 'Identify the surah', desc: 'Where does this verse live?', mixed: true, hifzSteps: [] },
  { key: 'identifyJuz', label: 'Identify the juz’', desc: 'Which part of 30?', mixed: true, hifzSteps: [] },
  { key: 'listening', label: 'Listening quiz', desc: 'Hear it, then choose what follows', mixed: true, hifzSteps: ['listen', 'repeat'] },
  { key: 'reciteAyah', label: 'Spoken recitation check', desc: 'Recite aloud — every word flagged until tally ✅', mixed: true, hifzSteps: ['read-check'] },
  { key: 'tajweed', label: 'Tajweed challenge', desc: 'Name the rule in the example', mixed: true, hifzSteps: [] },
  { key: 'translationMatch', label: 'Translation quiz', desc: 'Match meaning (Saheeh Int’l)', mixed: true, hifzSteps: [] },
  { key: 'dailyReview', label: 'Daily review challenge', desc: 'From your own hifz passages', mixed: false, hifzSteps: [] },
]

export const MIXED_KINDS: QuizExerciseKey[] = QUIZ_EXERCISES.filter((e) => e.mixed).map((e) => e.key)

export function quizExercise(key: string): ExerciseDef | undefined {
  return QUIZ_EXERCISES.find((e) => e.key === key)
}
