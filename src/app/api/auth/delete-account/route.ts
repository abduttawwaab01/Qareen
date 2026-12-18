import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, verifyPassword } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { removeMediaFile } from "@/lib/media"

/** Irreversible account deletion (data minimization). */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { password } = await readJson<{ password: string }>(req)
    const record = await db.user.findUnique({ where: { id: user.id } })
    if (!record || !(await verifyPassword(password ?? "", record.passwordHash))) {
      return fail("Please confirm your password to delete your account", 403)
    }
    // collect recitation files before the cascade so disk stays clean
    const mediaFiles = await db.postMedia.findMany({
      where: { post: { userId: user.id } },
      select: { storagePath: true },
    })
    // Anonymize + cascade personal data; keep an audit trace without PII.
    await db.user.delete({ where: { id: user.id } })
    for (const m of mediaFiles) await removeMediaFile(m.storagePath)
    await db.auditLog.create({
      data: { action: "ACCOUNT_DELETED", entity: "user", entityId: user.id, actorEmail: "redacted", metaJson: "{}" },
    })
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
