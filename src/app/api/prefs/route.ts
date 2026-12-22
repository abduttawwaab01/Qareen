import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok, readJson } from "@/lib/server-utils"

const FONTS = ["scheherazade", "amiri", "amiri-quran"]
const THEMES = ["light", "dark", "system"]
const READER_THEMES = ["ivory", "parchment", "night"]
const MODES = ["continuous", "ayah"]
const PROFICIENCY = ["beginner", "intermediate", "advanced", "hafiz"]
const QUIZ_SCOPES = ["auto", "all", "review", "surah", "juz", "custom"]
const QUIZ_DIFFICULTY = ["beginner", "intermediate", "advanced"]

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const body = await readJson<Record<string, unknown>>(req)
    const current = await db.userPreference.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} })
    const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
      const n = typeof v === "number" ? Math.round(v) : NaN
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
    }
    const list = (v: unknown, allowed: string[] | null, fallback: string[]) => {
      if (!Array.isArray(v)) return fallback
      const items = v.map(String)
      return allowed ? items.filter((i) => allowed.includes(i)) : items
    }
    const data = {
      theme: THEMES.includes(String(body.theme)) ? String(body.theme) : current.theme,
      interfaceLanguage: ["en", "ar"].includes(String(body.interfaceLanguage)) ? String(body.interfaceLanguage) : current.interfaceLanguage,
      arabicFont: FONTS.includes(String(body.arabicFont)) ? String(body.arabicFont) : current.arabicFont,
      arabicFontSize: clampInt(body.arabicFontSize, 20, 64, current.arabicFontSize),
      arabicLineHeight: clampInt(body.arabicLineHeight, 150, 300, current.arabicLineHeight),
      recitationMode: MODES.includes(String(body.recitationMode)) ? String(body.recitationMode) : current.recitationMode,
      showTranslation: typeof body.showTranslation === "boolean" ? body.showTranslation : current.showTranslation,
      translationCodes: JSON.stringify(list(body.translationCodes, null, JSON.parse(current.translationCodes))),
      showTransliteration: typeof body.showTransliteration === "boolean" ? body.showTransliteration : current.showTransliteration,
      wordByWordEnabled: typeof body.wordByWordEnabled === "boolean" ? body.wordByWordEnabled : current.wordByWordEnabled,
      bismillahOnLoad: typeof body.bismillahOnLoad === "boolean" ? body.bismillahOnLoad : current.bismillahOnLoad,
      readerTheme: READER_THEMES.includes(String(body.readerTheme)) ? String(body.readerTheme) : current.readerTheme,
      defaultReciter: typeof body.defaultReciter === "string" && body.defaultReciter.length < 64 ? body.defaultReciter : current.defaultReciter,
      arabicProficiency: PROFICIENCY.includes(String(body.arabicProficiency)) ? String(body.arabicProficiency) : current.arabicProficiency,
      focusAreas: JSON.stringify(list(body.focusAreas, null, JSON.parse(current.focusAreas)).slice(0, 6)),
      dailyMinutesGoal: clampInt(body.dailyMinutesGoal, 5, 240, current.dailyMinutesGoal),
      dailyAyatMemorizeGoal: clampInt(body.dailyAyatMemorizeGoal, 1, 50, current.dailyAyatMemorizeGoal),
      dailyAyatReadGoal: clampInt(body.dailyAyatReadGoal, 1, 200, current.dailyAyatReadGoal),
      gamificationEnabled: typeof body.gamificationEnabled === "boolean" ? body.gamificationEnabled : current.gamificationEnabled,
      // tajweed colouring in the reader (markup-based, all 6,236 ayat)
      tajweed: typeof body.tajweed === "boolean" ? body.tajweed : current.tajweed,
      quizScope: QUIZ_SCOPES.includes(String(body.quizScope)) ? String(body.quizScope) : current.quizScope,
      quizSurah: clampInt(body.quizSurah, 1, 114, current.quizSurah),
      quizJuz: clampInt(body.quizJuz, 1, 30, current.quizJuz),
      quizFromSurah: clampInt(body.quizFromSurah, 1, 114, current.quizFromSurah),
      quizToSurah: clampInt(body.quizToSurah, 1, 114, current.quizToSurah),
      quizLength: clampInt(body.quizLength, 3, 20, current.quizLength),
      quizDifficulty: QUIZ_DIFFICULTY.includes(String(body.quizDifficulty)) ? String(body.quizDifficulty) : current.quizDifficulty,
      onboardedAt: body.onboardedAt ? new Date() : current.onboardedAt,
    }
    if (data.quizToSurah < data.quizFromSurah) data.quizToSurah = data.quizFromSurah
    const prefs = await db.userPreference.update({ where: { userId: user.id }, data })
    const { prefsToJson } = await import("@/lib/serialize")
    return ok(prefsToJson(prefs))
  } catch (err) {
    return handleError(err)
  }
}
