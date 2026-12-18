import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { handleError, ok, readJson } from "@/lib/server-utils"

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const records = await db.downloadRecord.findMany({ where: { userId: user.id }, orderBy: { downloadedAt: "desc" } })
    return ok({
      records,
      capabilities: {
        quranText: "available",
        translationEn: "available",
        tajweedLessons: "available",
        audio: "streaming-only",
        audioNote: "Audio offline storage is pending per-reciter license confirmation (docs/CONTENT_SOURCES.md). Playback requires internet.",
      },
    })
  } catch (err) {
    return handleError(err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { kind, editionCode, sizeBytes } = await readJson<{ kind: string; editionCode: string; sizeBytes?: number }>(req)
    const allowed = [
      { kind: "quran-text", editionCode: "quran-uthmani" },
      { kind: "translation", editionCode: "en.sahih" },
      { kind: "tajweed-lessons", editionCode: "tajweed-v1" },
    ]
    if (!allowed.some((a) => a.kind === kind && a.editionCode === editionCode)) {
      return handleError(new Error("Unknown offline pack"))
    }
    const record = await db.downloadRecord.upsert({
      where: { userId_kind_editionCode: { userId: user.id, kind, editionCode } },
      create: { userId: user.id, kind, editionCode, sizeBytes: Math.max(0, Math.min(200_000_000, Math.round(sizeBytes ?? 0))) },
      update: { sizeBytes: Math.max(0, Math.min(200_000_000, Math.round(sizeBytes ?? 0))), downloadedAt: new Date() },
    })
    return ok({ record })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const { kind, editionCode } = await readJson<{ kind: string; editionCode: string }>(req)
    await db.downloadRecord.deleteMany({ where: { userId: user.id, kind, editionCode } })
    return ok({ removed: true })
  } catch (err) {
    return handleError(err)
  }
}
