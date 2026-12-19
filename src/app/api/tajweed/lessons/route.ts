import { db } from "@/lib/db"
import { handleError, ok } from "@/lib/server-utils"

/** Published Tajweed Academy lessons (10 modules). Content flags its review status honestly. */
export async function GET() {
  try {
    const lessons = await db.tajweedLesson.findMany({
      where: { isPublished: true },
      orderBy: [{ moduleKey: "asc" }, { orderIndex: "asc" }],
      select: {
        id: true, moduleKey: true, moduleTitle: true, orderIndex: true, title: true,
        titleArabic: true, summary: true, contentJson: true, riwayah: true, reviewStatus: true,
      },
    })
    const modules = new Map<string, { key: string; title: string; lessons: unknown[] }>()
    for (const l of lessons) {
      const m = modules.get(l.moduleKey) ?? { key: l.moduleKey, title: l.moduleTitle, lessons: [] as unknown[] }
      let content: unknown = {}
      try {
        content = JSON.parse(l.contentJson)
      } catch { /* defensive */ }
      m.lessons.push({ ...l, content, contentJson: undefined })
      modules.set(l.moduleKey, m)
    }
    return ok({
      modules: [...modules.values()],
      contentNotice:
        "Every lesson carries riwayah (Hafs 'an 'Asim) and review status. Lessons are marked 'awaiting scholarly review' until validated by a qualified teacher — displayed transparently in the app.",
    })
  } catch (err) {
    return handleError(err)
  }
}
