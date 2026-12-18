import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req, "PARENT")
    const links = await db.parentLink.findMany({
      where: { parentId: user.id },
      include: { child: { select: { id: true, name: true, email: true } } },
    })
    const children = await Promise.all(
      links.filter((l) => l.status === "linked" && l.childId).map(async (l) => {
        const [passages, attempts, activity] = await Promise.all([
          db.hifzPassage.findMany({ where: { userId: l.childId! }, select: { status: true, fromAyah: true, toAyah: true } }),
          db.quizAttempt.aggregate({ where: { userId: l.childId! }, _avg: { accuracy: true } }),
          db.dailyActivity.findMany({ where: { userId: l.childId! }, orderBy: { date: "desc" }, take: 14 }),
        ])
        return {
          linkId: l.id,
          child: l.child,
          passages: passages.length,
          stable: passages.filter((p) => p.status === "STABLE").length,
          quizAccuracy: attempts._avg.accuracy ?? null,
          recentActivity: activity.slice(0, 7).map((a) => ({ date: a.date, ayahRead: a.ayahRead, ayahMemorized: a.ayahMemorized, revisions: a.revisionsDone })),
          // parental scope excludes private notes & reflections by design
        }
      }),
    )
    return ok({ links, children })
  } catch (err) {
    return handleError(err)
  }
}

/** Link a child by their registered email. Consent is recorded on the link. */
export async function POST(req: NextRequest) {
  try {
    const parent = await requireUser(req, "PARENT")
    const { childEmail } = await readJson<{ childEmail: string }>(req)
    if (!childEmail) return fail("Child email is required")
    const child = await db.user.findUnique({ where: { email: childEmail.toLowerCase() } })
    if (!child || child.status !== "ACTIVE") return fail("No learner account exists with that email yet", 404)
    if (child.id === parent.id) return fail("You cannot link yourself")
    if (child.role === "ADMIN") return fail("Not permitted", 403)
    const link = await db.parentLink.upsert({
      where: { parentId_childEmail: { parentId: parent.id, childEmail: child.email } },
      create: { parentId: parent.id, childEmail: child.email, childId: child.id, status: "linked", consentGivenAt: new Date() },
      update: { status: "linked", childId: child.id, consentGivenAt: new Date() },
    })
    await db.auditLog.create({
      data: { actorId: parent.id, actorEmail: parent.email, action: "PARENT_LINKED", entity: "parent-link", entityId: link.id, metaJson: JSON.stringify({ childEmail: child.email, consent: "recorded" }) },
    })
    return ok({ link, simplificationNote: "This build records consent at link time; a full child-side approval flow is documented as pending in the backlog." })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const parent = await requireUser(req, "PARENT")
    const { linkId } = await readJson<{ linkId: string }>(req)
    await db.parentLink.deleteMany({ where: { id: linkId, parentId: parent.id } })
    return ok({ removed: true })
  } catch (err) {
    return handleError(err)
  }
}
