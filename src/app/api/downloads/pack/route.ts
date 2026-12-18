import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError } from "@/lib/server-utils"

/**
 * Offline pack payload. Only content whose terms permit client-side storage is
 * served here: Qur'an text (Tanzil, attribution-preserved), Saheeh International
 * translation, and Tajweed lesson content. Audio is never served for offline use.
 */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req)
    const kind = new URL(req.url).searchParams.get("kind")
    if (kind === "quran-text") {
      const rows = await db.ayah.findMany({
        orderBy: { globalNumber: "asc" },
        select: { surahId: true, numberInSurah: true, globalNumber: true, juz: true, page: true, sajdaFlag: true, texts: { where: { edition: { code: "quran-uthmani" } }, select: { text: true } } },
      })
      const surahs = await db.surah.findMany({ orderBy: { id: "asc" } })
      const payload = {
        pack: "quran-uthmani",
        version: 1,
        generatedAt: new Date().toISOString(),
        attribution: "Qur'an text: Tanzil.net (Uthmani Hafs) via AlQuran.cloud — attribution required; text unmodified",
        surahs: surahs.map((s) => ({ id: s.id, nameArabic: s.nameArabic, nameEnglish: s.nameEnglish, ayahCount: s.ayahCount })),
        ayat: rows.map((r) => ({ s: r.surahId, a: r.numberInSurah, t: r.texts[0]?.text ?? "" })),
      }
      return new Response(JSON.stringify(payload), {
        headers: { "Content-Type": "application/json", "Content-Disposition": 'inline; filename="qareen-quran-uthmani.json"' },
      })
    }
    if (kind === "translation") {
      const rows = await db.ayahText.findMany({
        where: { edition: { code: "en.sahih" } },
        orderBy: { ayahId: "asc" },
        select: { text: true, ayah: { select: { surahId: true, numberInSurah: true } } },
      })
      const payload = {
        pack: "en-sahih",
        version: 1,
        generatedAt: new Date().toISOString(),
        attribution: "Saheeh International translation via AlQuran.cloud — an interpretation of meanings, labeled with translator and edition",
        ayat: rows.map((r) => ({ s: r.ayah.surahId, a: r.ayah.numberInSurah, t: r.text })),
      }
      return new Response(JSON.stringify(payload), {
        headers: { "Content-Type": "application/json", "Content-Disposition": 'inline; filename="qareen-en-sahih.json"' },
      })
    }
    if (kind === "tajweed-lessons") {
      const lessons = await db.tajweedLesson.findMany({ where: { isPublished: true } })
      const payload = {
        pack: "tajweed-v1",
        version: 1,
        generatedAt: new Date().toISOString(),
        attribution: "Qareen Tajweed Academy lessons — authored content, riwayah Hafs 'an 'Asim, review status included per lesson",
        lessons,
      }
      return new Response(JSON.stringify(payload), {
        headers: { "Content-Type": "application/json", "Content-Disposition": 'inline; filename="qareen-tajweed.json"' },
      })
    }
    return fail("Unknown pack kind")
  } catch (err) {
    return handleError(err)
  }
}
