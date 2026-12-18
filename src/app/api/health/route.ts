import { db } from "@/lib/db"
import { handleError, ok } from "@/lib/server-utils"

export async function GET() {
  try {
    const [surahs, ayat, texts, reciters] = await Promise.all([
      db.surah.count(),
      db.ayah.count(),
      db.ayahText.count(),
      db.reciter.count({ where: { isActive: true } }),
    ])
    return ok({
      status: "healthy",
      corpus: { surahs, ayat, texts, reciters },
      integrity: surahs === 114 && ayat === 6236,
    })
  } catch (err) {
    return handleError(err)
  }
}
