import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"

const ROLES = ["GUEST", "LEARNER", "HIFZ_STUDENT", "TEACHER", "PARENT", "ADMIN"]
const STATUSES = ["ACTIVE", "DELETED"]

/** Admin: browse & search every account (paginated), with learning snapshot. */
export async function GET(req: NextRequest) {
  try {
    await requireUser(req, "ADMIN")
    const url = new URL(req.url)
    const q = url.searchParams.get("q")?.trim() ?? ""
    const role = url.searchParams.get("role") ?? ""
    const status = url.searchParams.get("status") ?? ""
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10) || 1)
    const pageSize = Math.min(100, Math.max(5, parseInt(url.searchParams.get("pageSize") ?? "25", 10) || 25))

    const where: Record<string, unknown> = {}
    if (q) where.OR = [{ email: { contains: q } }, { name: { contains: q } }]
    if (role && ROLES.includes(role)) where.role = role
    if (status && STATUSES.includes(status)) where.status = status

    const [total, users] = await Promise.all([
      db.user.count({ where }),
      db.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true, email: true, name: true, role: true, status: true, locale: true,
          emailVerifiedAt: true, createdAt: true, lastSyncAt: true, xp: true, streak: true,
          _count: { select: { hifzPassages: true, memberships: true, classesTaught: true, sessions: true } },
        },
      }),
    ])

    return ok({
      total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)),
      users: users.map((u) => ({
        id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, locale: u.locale,
        emailVerified: !!u.emailVerifiedAt, createdAt: u.createdAt, lastSyncAt: u.lastSyncAt,
        xp: u.xp, streak: u.streak,
        hifzPassages: u._count.hifzPassages, classesJoined: u._count.memberships,
        classesTaught: u._count.classesTaught,
      })),
    })
  } catch (err) {
    return handleError(err)
  }
}
