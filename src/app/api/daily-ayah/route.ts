import { getCorpus } from "@/lib/corpus"
import { handleError, ok } from "@/lib/server-utils"

// Verse of the day — date-seeded from a curated list of well-known references,
// all served from the verified local corpus.
const CURATED: [number, number][] = [
  [2, 255], [2, 286], [3, 8], [3, 173], [3, 26], [7, 23], [9, 51], [10, 57], [12, 64], [13, 28],
  [14, 7], [16, 97], [17, 80], [20, 114], [23, 97], [25, 63], [25, 74], [27, 62], [28, 24], [29, 69],
  [33, 56], [36, 82], [39, 53], [40, 60], [41, 33], [48, 29], [55, 1], [57, 4], [59, 22], [59, 23],
  [65, 3], [67, 1], [73, 20], [87, 1], [89, 27], [93, 4], [94, 5], [97, 1], [112, 1], [113, 1],
]

export async function GET() {
  try {
    const corpus = await getCorpus()
    const dayKey = new Date().toISOString().slice(0, 10)
    const seed = Number(dayKey.replaceAll("-", "")) % CURATED.length
    const [s, a] = CURATED[seed]
    const hit = corpus.find((c) => c.surahId === s && c.ayahNumber === a)!
    return ok({
      date: dayKey,
      surahId: s,
      ayahNumber: a,
      uthmani: hit.uthmani,
      translation: hit.translation,
      transliteration: hit.transliteration,
    })
  } catch (err) {
    return handleError(err)
  }
}
