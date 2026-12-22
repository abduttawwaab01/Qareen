// Qareen — shared serialization helpers for API responses.
export function prefsToJson(p: {
  theme: string
  interfaceLanguage: string
  arabicFont: string
  arabicFontSize: number
  arabicLineHeight: number
  recitationMode: string
  showTranslation: boolean
  translationCodes: string
  showTransliteration: boolean
  wordByWordEnabled: boolean
  bismillahOnLoad: boolean
  readerTheme: string
  defaultReciter: string
  arabicProficiency: string
  focusAreas: string
  dailyMinutesGoal: number
  dailyAyatMemorizeGoal: number
  dailyAyatReadGoal: number
  gamificationEnabled: boolean
  tajweed: boolean
  quizScope: string
  quizSurah: number
  quizJuz: number
  quizFromSurah: number
  quizToSurah: number
  quizLength: number
  quizDifficulty: string
  onboardedAt: Date | null
}) {
  return {
    theme: p.theme as 'light' | 'dark' | 'system',
    interfaceLanguage: p.interfaceLanguage,
    arabicFont: p.arabicFont,
    arabicFontSize: p.arabicFontSize,
    arabicLineHeight: p.arabicLineHeight,
    recitationMode: p.recitationMode,
    showTranslation: p.showTranslation,
    translationCodes: JSON.parse(p.translationCodes) as string[],
    showTransliteration: p.showTransliteration,
    wordByWordEnabled: p.wordByWordEnabled,
    bismillahOnLoad: p.bismillahOnLoad,
    readerTheme: p.readerTheme,
    defaultReciter: p.defaultReciter,
    arabicProficiency: p.arabicProficiency,
    focusAreas: JSON.parse(p.focusAreas) as string[],
    dailyMinutesGoal: p.dailyMinutesGoal,
    dailyAyatMemorizeGoal: p.dailyAyatMemorizeGoal,
    dailyAyatReadGoal: p.dailyAyatReadGoal,
    gamificationEnabled: p.gamificationEnabled,
    tajweed: p.tajweed,
    quizScope: p.quizScope,
    quizSurah: p.quizSurah,
    quizJuz: p.quizJuz,
    quizFromSurah: p.quizFromSurah,
    quizToSurah: p.quizToSurah,
    quizLength: p.quizLength,
    quizDifficulty: p.quizDifficulty,
    onboardedAt: p.onboardedAt,
  }
}
