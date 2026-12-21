import { db } from "@/lib/db"
import { handleError, ok } from "@/lib/server-utils"

/** Navigation map for juz / hizb-quarter (rub) / manzil — each entry points to its first ayah. */
export async function GET() {
  try {
    const ayat = await db.ayah.findMany({
      orderBy: { globalNumber: "asc" },
      select: { globalNumber: true, surahId: true, numberInSurah: true, juz: true, hizbQuarter: true, manzil: true, page: true },
    })
    const first = <T extends number | null>(key: "juz" | "hizbQuarter" | "manzil") => {
      const map = new Map<number, { surahId: number; ayahNumber: number; globalNumber: number; page: number | null }>()
      for (const a of ayat) {
        const v = a[key]
        if (v == null || map.has(v)) continue
        map.set(v, { surahId: a.surahId, ayahNumber: a.numberInSurah, globalNumber: a.globalNumber, page: a.page })
      }
      return Array.from(map.entries()).sort((x, y) => x[0] - y[0]).map(([id, at]) => ({ id, ...at }))
    }
    return ok({
      juz: first("juz"),
      rub: first("hizbQuarter"),
      manzil: first("manzil"),
      attribution: "Divisions derived from the verified Tanzil/Uthmani corpus (same data as the reader).",
    })
  } catch (err) {
    return handleError(err)
  }
}
