import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser, getSessionUser } from "@/lib/auth"
import { fail, handleError, ok, rateLimit, clientIp } from "@/lib/server-utils"
import { checkAdab } from "@/lib/adab"
import { mediaKindFor, saveMediaFile, removeMediaFile, MAX_MEDIA_BYTES, MAX_IMAGE_BYTES } from "@/lib/media"
import { getSettings } from "@/lib/settings"
import { normalizeEmbed } from "@/lib/embeds"

/**
 * Community feed — encouragement, milestones, introductions and RECITATIONS
 * between memorizers.
 *
 * Adab & data stewardship:
 *  - Every user post is TEMPORARY by design: 24h, 48h, or a custom duration up
 *    to 72 hours (admin may extend up to a year or pin permanently). Expired
 *    posts — including their recitation media files — are deleted automatically,
 *    so the platform stays free and light for everyone, anytime.
 *  - Recitations (audio or video) are optional attachments; video carries a
 *    modesty reminder in the UI and everything is members-only by auth.
 *  - Feedback settings: the author chooses who may comment/correct on each post
 *    (everyone, teachers only, or nobody) via allowFeedback.
 */

const MAX_HOURS_USER = 72
const MAX_HOURS_ADMIN = 24 * 365
const BODY_MAX = 500
const ANNOUNCEMENT_MAX = 1000
const USER_KINDS = ["post", "milestone", "intro", "recitation"]
const ADMIN_KINDS = ["announcement"]
const FEEDBACK_MODES = ["off", "members", "teachers"]

/** Lazy but reliable sweep: every feed read (and every post creation) removes
 *  everything past its expiry — database rows AND media files on disk. */
async function purgeExpired(): Promise<number> {
  const expiring = await db.communityPost.findMany({
    where: { expiresAt: { not: null, lt: new Date() } },
    select: { id: true, media: { select: { storagePath: true } } },
  })
  if (!expiring.length) return 0
  for (const p of expiring) {
        for (const m of p.media) await removeMediaFile(m.storagePath)
      }
  const res = await db.communityPost.deleteMany({
    where: { id: { in: expiring.map((p) => p.id) } },
  })
  return res.count
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req)
    await purgeExpired()
    const url = new URL(req.url)
    const cursor = url.searchParams.get("before") // ISO date cursor
    const announcementsOnly = url.searchParams.get("announcementsOnly") === "1"
    const isAdmin = !!user && (user.role === "ADMIN" || user.isSuperAdmin)
    const isSuper = !!user?.isSuperAdmin

    const where: Record<string, unknown> = {}
    if (cursor) where.createdAt = { lt: new Date(cursor) }
    if (announcementsOnly) {
      where.kind = "announcement"
      where.pinned = true
    }
    if (!isAdmin) {
      where.status = "VISIBLE"
      where.OR = [{ expiresAt: null }, { expiresAt: { gt: new Date() } }]
    }

    const posts = await db.communityPost.findMany({
      where,
      orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
      take: 30,
      include: {
        user: { select: { id: true, name: true, role: true, xp: true, streak: true, isSuperAdmin: true, teacherStatus: true, memberTier: true } },
        likes: { select: { userId: true } },
        media: { select: { id: true, kind: true, mimeType: true, sizeBytes: true } },
        _count: { select: { comments: true } },
      },
    })
    const now = Date.now()
    const settings = await getSettings()
    return ok({
      posts: posts.map((p) => ({
        id: p.id,
        body: p.body,
        kind: p.kind,
        meta: JSON.parse(p.metaJson || "{}"),
        createdAt: p.createdAt,
        expiresAt: p.expiresAt,
        timeLeftMs: p.expiresAt ? Math.max(0, p.expiresAt.getTime() - now) : null,
        pinned: p.pinned,
        status: p.status,
        allowFeedback: p.allowFeedback,
        media: p.media[0] ?? null,
        embed: p.embedUrl ? { url: p.embedUrl, provider: p.embedProvider, type: p.embedType, sourceUrl: p.sourceUrl } : null,
        commentsCount: p._count.comments,
        author: p.user.name || "Anonymous learner",
        authorRole: p.user.role,
        authorId: p.user.id,
        authorXp: p.user.xp,
        authorStreak: p.user.streak,
        authorIsSuperAdmin: p.user.isSuperAdmin,
        authorTeacherStatus: p.user.teacherStatus,
        authorMemberTier: p.user.memberTier,
        likes: p.likes.length,
        likedByMe: !!user && p.likes.some((l) => l.userId === user.id),
        mine: !!user && p.userId === user.id,
      })),
      maxHoursUser: isSuper ? null : Math.min(MAX_HOURS_USER, settings.limits.maxPostHours),
      maxUploadMb: isSuper ? null : settings.limits.maxUploadMb,
      maxActiveUploads: isSuper ? null : settings.limits.maxActiveUploadsPerUser,
      embedsEnabled: settings.features.communityEmbeds,
      superAdminEmail: settings.contact.superAdminEmail,
      admin: isAdmin,
      superAdmin: isSuper,
      viewerSignedIn: !!user,
    })
  } catch (err) {
    return handleError(err)
  }
}

/** Create a post — JSON or multipart (multipart adds an optional recitation file). */
export async function POST(req: NextRequest) {
  try {
    const me = await requireUser(req)
    const isSuper = !!me.isSuperAdmin
    if (!isSuper && !rateLimit(`post:${clientIp(req)}:${me.id}`, 10, 60_000)) return fail("Posting too fast — take a breath", 429)
    const isAdmin = me.role === "ADMIN" || isSuper
    const settings = await getSettings()

    let body = ""
    let kind = "post"
    let hours: number | undefined
    let allowFeedback = "members"
    let meta: Record<string, unknown> = {}
    let mediaFile: File | null = null
    let embedUrl: string | null = null

    const ct = req.headers.get("content-type") ?? ""
    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData()
      body = String(fd.get("body") ?? "")
      kind = String(fd.get("kind") ?? "post")
      allowFeedback = String(fd.get("allowFeedback") ?? "members")
      const h = fd.get("hours")
      if (h !== null && String(h) !== "" && String(h) !== "null") hours = Number(h)
      const m = fd.get("meta")
      if (typeof m === "string" && m.trim()) {
        try { meta = JSON.parse(m) } catch { /* ignore malformed meta */ }
      }
      const f = fd.get("media")
      if (f instanceof File && f.size > 0) mediaFile = f
      if (fd.get("embedUrl")) embedUrl = String(fd.get("embedUrl"))
    } else {
      const json = await req.json().catch(() => ({}) as Record<string, unknown>)
      body = String(json.body ?? "")
      kind = String(json.kind ?? "post")
      allowFeedback = String(json.allowFeedback ?? "members")
      if (typeof json.hours === "number") hours = json.hours
      if (json.meta && typeof json.meta === "object") meta = json.meta as Record<string, unknown>
      if (typeof json.embedUrl === "string") embedUrl = json.embedUrl
    }

    const text = body.trim()
    const embed = embedUrl ? normalizeEmbed(embedUrl) : null
    if (embedUrl && !embed) return fail("Use a supported YouTube, TikTok, Facebook, Instagram or X video link")
    if (!text && !embed && !mediaFile) return fail("Say something encouraging, attach media, or add a supported video")
    if (embed && !settings.features.communityEmbeds) return fail("Video embeds are disabled by the admin", 403)

    // ── verse attachment (shared from the reader): sanitised into meta.verse ──
    if (meta && typeof meta.verse === "object" && meta.verse !== null) {
      const v = meta.verse as Record<string, unknown>
      const sid = Math.round(Number(v.surahId))
      const ay = Math.round(Number(v.ayahNumber))
      if (
        Number.isFinite(sid) && sid >= 1 && sid <= 114 &&
        Number.isFinite(ay) && ay >= 1 && ay <= 286 &&
        typeof v.arabic === "string" && v.arabic.trim().length > 0
      ) {
        meta.verse = {
          surahId: sid,
          ayahNumber: ay,
          surahName: String(v.surahName ?? `Surah ${sid}`).slice(0, 60),
          arabic: String(v.arabic).slice(0, 2000),
          translation: String(v.translation ?? "").slice(0, 1200),
        }
      } else {
        delete meta.verse
      }
    }

    const requestedKind = kind
    if (ADMIN_KINDS.includes(requestedKind) && !isAdmin) return fail("Only the admin may post announcements", 403)
    const safeKind = USER_KINDS.includes(requestedKind)
      ? requestedKind
      : isAdmin && ADMIN_KINDS.includes(requestedKind)
        ? requestedKind
        : "post"

    if (!FEEDBACK_MODES.includes(allowFeedback)) allowFeedback = "members"

    const maxLen = isSuper ? 20000 : (safeKind === "announcement" ? ANNOUNCEMENT_MAX : BODY_MAX)
    if (text.length > maxLen) return fail(`Posts are limited to ${maxLen} characters`)
    const adab = checkAdab(text)
    if (!adab.ok) return fail(adab.error)

    // ── duration: 24h | 48h | custom ≤72h for users; admin may extend up to 1 year or pin permanently; super admin is app-limitless ──
    let expiresAt: Date | null = null
    let pinned = false
    if (typeof hours === "number") {
      const h = Math.round(hours)
      if (!Number.isFinite(hours) || h <= 0) return fail("Duration must be a positive number of hours")
      if (!isAdmin && h > settings.limits.maxPostHours) {
        return fail(`Updates can last at most ${settings.limits.maxPostHours} hours (custom up to 72h). Contact ${settings.contact.superAdminEmail} if you need longer.`)
      }
      if (isAdmin && !isSuper && h > MAX_HOURS_ADMIN) return fail(`Admin posts may last at most ${MAX_HOURS_ADMIN} hours (or be pinned permanently)`)
      expiresAt = new Date(Date.now() + h * 3600_000)
    } else if (safeKind === "announcement") {
      // admin announcement without an explicit duration: pinned and permanent until removed
      pinned = true
      expiresAt = null
    } else {
      // default: one day, matching the feed's light-footprint promise
      expiresAt = new Date(Date.now() + 24 * 3600_000)
    }

    // ── optional attachment: recitations (audio/video) for members; announcements may also carry overlay art ──
    let mediaRow: { kind: string; mimeType: string; sizeBytes: number; storagePath: string } | null = null
    if (mediaFile) {
      if (!settings.features.uploads && !isSuper) return fail("Uploads are temporarily disabled by the admin", 403)
      if (!isAdmin) {
        const activeCount = await db.postMedia.count({ where: { post: { userId: me.id, expiresAt: { gt: new Date() } } } })
        if (activeCount >= settings.limits.maxActiveUploadsPerUser) {
          return fail(`You have ${activeCount} active upload${activeCount === 1 ? "" : "s"}. It frees up automatically at expiry — contact ${settings.contact.superAdminEmail} for extra slots.`)
        }
      }
      const mime = (mediaFile.type || "").split(";")[0].trim().toLowerCase()
      const mKind = mediaKindFor(mediaFile.type || mime)
      if (!mKind) return fail("Only audio, video, or image files can be attached.")
      const cap = isSuper
        ? Number.MAX_SAFE_INTEGER
        : (mKind === "image" ? Math.max(MAX_IMAGE_BYTES, settings.limits.maxUploadMb * 1024 * 1024) : Math.min(MAX_MEDIA_BYTES, settings.limits.maxUploadMb * 1024 * 1024))
      if (mediaFile.size > cap) return fail(`Attachments are limited to ${Math.round(cap / 1024 / 1024)} MB. Contact ${settings.contact.superAdminEmail} for a larger allowance.`)
      if (mediaFile.size < 512) return fail("That file seems empty — please try again.")
      const buf = Buffer.from(await mediaFile.arrayBuffer())
      const storagePath = await saveMediaFile(buf, mime || (mKind === "video" ? "video/webm" : "audio/webm"))
      mediaRow = { kind: mKind, mimeType: mime || (mKind === "video" ? "video/webm" : "audio/webm"), sizeBytes: buf.length, storagePath }
    }

    try {
      const post = await db.communityPost.create({
        data: {
          userId: me.id,
          body: text,
          kind: safeKind,
          metaJson: JSON.stringify(meta ?? {}),
          expiresAt,
          embedUrl: embed?.embedUrl ?? null,
          embedProvider: embed?.provider ?? null,
          embedType: embed?.type ?? null,
          sourceUrl: embed?.sourceUrl ?? null,
          pinned,
          status: "VISIBLE",
          allowFeedback,
          ...(mediaRow ? { media: { create: mediaRow } } : {}),
        },
      })
      await purgeExpired()
      return ok({ id: post.id, createdAt: post.createdAt, expiresAt: post.expiresAt, hasMedia: !!mediaRow })
    } catch (e) {
      // roll back the file if the row failed, so disk never orphans
      if (mediaRow) await removeMediaFile(mediaRow.storagePath)
      throw e
    }
  } catch (err) {
    return handleError(err)
  }
}
