import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

/** GDPR-style data export: everything the user owns, as a JSON download. */
export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const [prefs, bookmarks, notes, reading, activity, plans, passages, attempts, lessonProgress, reminders, downloads] =
      await Promise.all([
        db.userPreference.findUnique({ where: { userId: user.id } }),
        db.bookmark.findMany({ where: { userId: user.id } }),
        db.note.findMany({ where: { userId: user.id } }),
        db.readingProgress.findUnique({ where: { userId: user.id } }),
        db.dailyActivity.findMany({ where: { userId: user.id } }),
        db.hifzPlan.findMany({ where: { userId: user.id } }),
        db.hifzPassage.findMany({ where: { userId: user.id } }),
        db.quizAttempt.findMany({ where: { userId: user.id } }),
        db.lessonProgress.findMany({ where: { userId: user.id } }),
        db.reminderSetting.findMany({ where: { userId: user.id } }),
        db.downloadRecord.findMany({ where: { userId: user.id } }),
      ])
    const payload = {
      exportedAt: new Date().toISOString(),
      account: { id: user.id, email: user.email, name: user.name, role: user.role, createdAt: undefined },
      preferences: prefs,
      bookmarks,
      notes,
      readingProgress: reading,
      dailyActivity: activity,
      hifzPlans: plans,
      hifzPassages: passages,
      quizAttempts: attempts,
      tajweedProgress: lessonProgress,
      reminders,
      offlineDownloads: downloads,
      notesAboutData: "Qur'anic text and translations are not included: they are licensed content served from the verified corpus, not personal data.",
    }
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="qareen-export-${user.id}.json"`,
      },
    })
  } catch (err) {
    return handleError(err)
  }
}
