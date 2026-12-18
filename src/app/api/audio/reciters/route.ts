import { db } from "@/lib/db"
import { handleError, ok } from "@/lib/server-utils"

export async function GET() {
  try {
    const reciters = await db.reciter.findMany({
      where: { isActive: true },
      orderBy: { sortIndex: "asc" },
      select: {
        id: true, name: true, nameArabic: true, style: true, source: true,
        attribution: true, licenseStatus: true, coverage: true,
      },
    })
    return ok({
      reciters,
      sourceNotice:
        "Recitation audio is streamed from everyayah.com. Attribution is preserved per reciter. Offline redistribution of audio is not enabled pending per-reciter license confirmation.",
    })
  } catch (err) {
    return handleError(err)
  }
}
