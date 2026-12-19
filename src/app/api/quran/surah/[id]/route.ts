import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { getSessionUser } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"

/** Surah reader data: ayat with edition-scoped texts + user overlays (bookmarks/notes). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params
    const surahId = Number(id)
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) return fail("Surah number must be 1-114")
    const focus = Number(new URL(req.url).searchParams.get("ayah") ?? "0") || null

    const surah = await db.surah.findUnique({ where: { id: surahId } })
    if (!surah) return fail("Surah not found", 404)

    const ayat = await db.ayah.findMany({
      where: { surahId },
      orderBy: { numberInSurah: "asc" },
      include: { texts: { select: { editionId: true, text: true } } },
    })

    const editions = await db.edition.findMany({
      select: { id: true, code: true, attribution: true, name: true, kind: true, language: true },
    })
    const edById = new Map(editions.map((e) => [e.id, e]))

    const user = await getSessionUser(req)
    let bookmarks = new Set<number>()
    let notes = new Map<number, string>()
    if (user) {
      const [bm, nt] = await Promise.all([
        db.bookmark.findMany({ where: { userId: user.id, surahId }, select: { ayahNumber: true } }),
        db.note.findMany({ where: { userId: user.id, surahId }, select: { ayahNumber: true, body: true } }),
      ])
      bookmarks = new Set(bm.map((b) => b.ayahNumber))
      notes = new Map(nt.map((n) => [n.ayahNumber, n.body]))
    }

    const items = ayat.map((a) => {
      const byEdition: Record<string, string> = {}
      for (const t of a.texts) {
        const ed = edById.get(t.editionId) as { code: string } | undefined
        if (ed) byEdition[ed.code] = t.text
      }
      return {
        number: a.numberInSurah,
        globalNumber: a.globalNumber,
        juz: a.juz,
        page: a.page,
        hizbQuarter: a.hizbQuarter,
        manzil: a.manzil,
        sajda: a.sajdaFlag > 0,
        bismillahSplit: a.bismillahSplit === 1,
        uthmani: byEdition["quran-uthmani"] ?? "",
        translation: byEdition["en.sahih"] ?? null,
        transliteration: byEdition["en.transliteration"] ?? null,
        bookmarked: bookmarks.has(a.numberInSurah),
        note: notes.get(a.numberInSurah) ?? null,
      }
    })
    if (items.some((i) => !i.uthmani)) return fail("Corpus integrity error: missing canonical text", 500)

    return ok({
      surah,
      ayat: items,
      focus,
      editions: editions.map((e) => ({ code: e.code, name: e.name, kind: e.kind, language: e.language, attribution: e.attribution })),
    })
  } catch (err) {
    return handleError(err)
  }
}
