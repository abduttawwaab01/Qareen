// Qareen — Tajweed Academy seed: 10 modules, ~40 authored lessons.
// Idempotent. Run: npm run db:seed
import { TAJWEED_MODULES_A } from "../src/content/tajweed-modules-1-5"
import { TAJWEED_MODULES_B } from "../src/content/tajweed-modules-6-10"
import type { TajweedLessonSeed } from "../src/content/tajweed-modules-1-5"
import { createNodeClient } from "./client"

const db = createNodeClient()

async function main() {
  const modules = [...TAJWEED_MODULES_A, ...TAJWEED_MODULES_B]
  const lessons: (TajweedLessonSeed & { reviewStatus?: string })[] = modules.flatMap((m) =>
    m.lessons.map((l) => ({ ...l, moduleKey: l.moduleKey || m.key, moduleTitle: l.moduleTitle || m.title })),
  )
  let n = 0
  for (const l of lessons) {
    await db.tajweedLesson.upsert({
      where: { id: l.id },
      create: {
        id: l.id,
        moduleKey: l.moduleKey,
        moduleTitle: l.moduleTitle,
        orderIndex: l.orderIndex,
        title: l.title,
        titleArabic: l.titleArabic,
        summary: l.summary,
        contentJson: JSON.stringify(l.content),
        riwayah: "Hafs 'an 'Asim",
        reviewStatus: "awaiting_scholarly_review",
        isPublished: true,
      },
      update: {
        title: l.title,
        titleArabic: l.titleArabic,
        summary: l.summary,
        contentJson: JSON.stringify(l.content),
        orderIndex: l.orderIndex,
        moduleTitle: l.moduleTitle,
      },
    })
    n += 1
  }
  const total = await db.tajweedLesson.count()
  const published = await db.tajweedLesson.count({ where: { isPublished: true } })
  console.log({ seeded: n, total, published, modules: modules.length })
  if (total < 30) throw new Error("expected at least 30 lessons")
  console.log("tajweed seed OK")
}

main().finally(() => db.$disconnect())
