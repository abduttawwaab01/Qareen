import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { externalHeadOk } from "@/lib/external-fetch"

/**
 * Content import jobs. "validate-audio" performs a REAL compliance probe:
 * it HEAD-checks a sample of each active reciter's audio files and records
 * provenance + results. Other import kinds are recorded as awaiting_approval
 * so the approval-before-publish policy stays explicit.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req, "ADMIN")
    const { kind } = await readJson<{ kind: string }>(req)
    if (kind !== "validate-audio") {
      const job = await db.importJob.create({
        data: { kind: kind?.slice(0, 40) ?? "unknown", source: "manual", status: "awaiting_approval", createdBy: user.id, finishedAt: new Date(), reportJson: JSON.stringify({ note: "Import drafted; approval and verified-source fetch required before publishing." }) },
      })
      await db.auditLog.create({ data: { actorId: user.id, actorEmail: user.email, action: "IMPORT_DRAFTED", entity: "import-job", entityId: job.id, metaJson: JSON.stringify({ kind }) } })
      return ok({ job })
    }

    const job = await db.importJob.create({ data: { kind, source: "everyayah.com", status: "running", createdBy: user.id } })
    const reciters = await db.reciter.findMany({ where: { isActive: true }, orderBy: { sortIndex: "asc" }, take: 10 })
    const results: { reciter: string; ok: boolean; status?: number }[] = []
    for (const r of reciters) {
      const probe = r.urlTemplate.replace("SSSAAA", "001001")
      const okRes = await externalHeadOk(probe)
      results.push({ reciter: r.id, ok: okRes })
    }
    const passed = results.filter((r) => r.ok).length
    const report = {
      probe: "HEAD 001001.mp3 per reciter (sample of first 10)",
      passed,
      failed: results.length - passed,
      results,
      attribution: "everyayah.com — attribution preserved per reciter; offline redistribution pending license confirmation",
      integrity: { surahs: await db.surah.count(), ayat: await db.ayah.count() },
    }
    const finished = await db.importJob.update({
      where: { id: job.id },
      data: { status: passed === results.length ? "done" : "failed", finishedAt: new Date(), reportJson: JSON.stringify(report) },
    })
    await db.auditLog.create({ data: { actorId: user.id, actorEmail: user.email, action: "IMPORT_AUDIO_VALIDATED", entity: "import-job", entityId: job.id, metaJson: JSON.stringify({ passed, failed: results.length - passed }) } })
    return ok({ job: finished })
  } catch (err) {
    return handleError(err)
  }
}
