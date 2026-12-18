import { db } from "@/lib/db"
import { handleError, ok } from "@/lib/server-utils"

export async function GET() {
  try {
    const surahs = await db.surah.findMany({ orderBy: { id: "asc" } })
    const juz = await db.ayah.groupBy({ by: ["juz"], _min: { globalNumber: true }, _max: { globalNumber: true }, orderBy: { juz: "asc" } })
    return ok({
      surahs,
      juzRanges: juz.map((j) => ({ juz: j.juz, from: j._min.globalNumber, to: j._max.globalNumber })),
      attribution: {
        text: "Qur'an text: Tanzil.net (Uthmani Hafs script) via AlQuran.cloud — unmodified",
        translation: "English: Saheeh International via AlQuran.cloud (interpretation of meanings)",
        transliteration: "Transliteration learning aid via AlQuran.cloud",
      },
    })
  } catch (err) {
    return handleError(err)
  }
}
