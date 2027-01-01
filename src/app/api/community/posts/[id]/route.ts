import { NextRequest } from "next/server"
import { db } from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok, readJson } from "@/lib/server-utils"
import { mediaKindFor, removeMediaFile, saveMediaFile, MAX_IMAGE_BYTES, MAX_MEDIA_BYTES } from "@/lib/media"
import { getSettings } from "@/lib/settings"
import { checkAdab } from "@/lib/adab"

/**
 * Single post management.
 *  - DELETE: the author may delete their own post at any time; the admin may
 *    delete any post (moderation, audit-logged).
 *  - PATCH: admin only — hide/unhide (adab moderation), pin/unpin, extend the
 *    lifetime, or edit an announcement's text, overlay metadata and art.
 */

const MAX_EXTEND_HOURS = 24 * 365
const THEMES = ["emerald", "gold", "night", "rose"]

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireUser(req, "ADMIN")
    const { id } = await ctx.params
    const post = await db.communityPost.findUnique({
      where: { id },
      include: { media: { select: { id: true, kind: true, mimeType: true, sizeBytes: true, storagePath: true } } },
    })
    if (!post) return fail("Post not found", 404)

    const ct = req.headers.get("content-type") ?? ""
    let action = ""
    let hours: number | undefined
    let edit: { body: string; meta: Record<string, unknown>; file: File | null; removeMedia: boolean } | null = null
    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData()
      action = String(fd.get("action") ?? "")
      const h = fd.get("hours")
      if (h !== null && String(h) !== "") hours = Number(h)
      if (action === "edit") {
        let meta: Record<string, unknown> = {}
        const rawMeta = fd.get("meta")
        if (typeof rawMeta === "string" && rawMeta.trim()) {
          try { const parsed = JSON.parse(rawMeta); if (parsed && typeof parsed === "object") meta = parsed as Record<string, unknown> } catch { /* validated below */ }
        }
        const f = fd.get("media")
        edit = {
          body: String(fd.get("body") ?? ""),
          meta,
          file: f instanceof File && f.size > 0 ? f : null,
          removeMedia: String(fd.get("removeMedia") ?? "") === "1" || String(fd.get("removeMedia") ?? "") === "true",
        }
      }
    } else {
      const b = await readJson<Record<string, unknown>>(req)
      action = String(b.action ?? "")
      if (typeof b.hours === "number") hours = b.hours
      if (action === "edit") {
        edit = {
          body: String(b.body ?? ""),
          meta: b.meta && typeof b.meta === "object" ? b.meta as Record<string, unknown> : {},
          file: null,
          removeMedia: b.removeMedia === true,
        }
      }
    }

    if (action === "edit") {
      if (post.kind !== "announcement") return fail("Only announcements can be edited here", 400)
      if (!edit) return fail("Missing announcement fields")
      const text = edit.body.trim()
      if (!text) return fail("Announcement message is required")
      const settings = await getSettings()
      const maxLen = admin.isSuperAdmin ? 20000 : 1000
      if (text.length > maxLen) return fail(`Announcements are limited to ${maxLen} characters`)
      const adab = checkAdab(text)
      if (!adab.ok) return fail(adab.error)

      let prevMeta: Record<string, unknown> = {}
      try { const parsed = JSON.parse(post.metaJson || "{}"); if (parsed && typeof parsed === "object") prevMeta = parsed } catch {}
      const nextMeta: Record<string, unknown> = { ...prevMeta }
      if (Object.prototype.hasOwnProperty.call(edit.meta, "title")) {
        const title = String(edit.meta.title ?? "").trim().slice(0, 80)
        if (title) nextMeta.title = title
        else delete nextMeta.title
      }
      if (Object.prototype.hasOwnProperty.call(edit.meta, "marquee")) {
        const marquee = String(edit.meta.marquee ?? "").trim().slice(0, 120)
        if (marquee) nextMeta.marquee = marquee
        else delete nextMeta.marquee
      }
      if (Object.prototype.hasOwnProperty.call(edit.meta, "theme")) {
        const theme = String(edit.meta.theme ?? "")
        nextMeta.theme = THEMES.includes(theme) ? theme : "emerald"
      }
      nextMeta.editedAt = new Date().toISOString()

      // Optional art replacement/removal. Save the new file first, keep the old
      // ones until the database transaction commits, then clean up.
      let newMedia: { kind: string; mimeType: string; sizeBytes: number; storagePath: string } | null = null
      if (edit.file) {
        const mime = (edit.file.type || "").split(";")[0].trim().toLowerCase()
        const kind = mediaKindFor(edit.file.type || mime)
        if (!kind || kind === "audio") return fail("Announcement art must be an image or a video")
        const cap = admin.isSuperAdmin
          ? Number.MAX_SAFE_INTEGER
          : (kind === "image" ? Math.max(MAX_IMAGE_BYTES, settings.limits.maxUploadMb * 1024 * 1024) : Math.min(MAX_MEDIA_BYTES, settings.limits.maxUploadMb * 1024 * 1024))
        if (edit.file.size > cap) return fail(`Announcement art is limited to ${Math.round(cap / 1024 / 1024)} MB.`)
        if (edit.file.size < 512) return fail("That file seems empty — please try again.")
        const buf = Buffer.from(await edit.file.arrayBuffer())
        const storagePath = await saveMediaFile(buf, mime || (kind === "video" ? "video/webm" : "image/png"))
        newMedia = { kind, mimeType: mime || (kind === "video" ? "video/webm" : "image/png"), sizeBytes: buf.length, storagePath }
      }

      try {
        const ops: any[] = [
          db.communityPost.update({ where: { id }, data: { body: text, metaJson: JSON.stringify(nextMeta) } }),
        ]
        if (newMedia) {
          ops.push(db.postMedia.deleteMany({ where: { postId: id } }))
          ops.push(db.postMedia.create({ data: { postId: id, ...newMedia } }))
        } else if (edit.removeMedia) {
          ops.push(db.postMedia.deleteMany({ where: { postId: id } }))
        }
        await db.$transaction(ops)
      } catch (e) {
        if (newMedia) await removeMediaFile(newMedia.storagePath)
        throw e
      }
      if (newMedia || edit.removeMedia) {
        for (const old of post.media) await removeMediaFile(old.storagePath)
      }
      await db.auditLog.create({
        data: {
          actorId: admin.id, actorEmail: admin.email, action: "post.edit",
          entity: "CommunityPost", entityId: id,
          metaJson: JSON.stringify({
            title: nextMeta.title ?? null,
            media: newMedia ? "replaced" : edit.removeMedia ? "removed" : "unchanged",
            editedAt: nextMeta.editedAt,
          }),
        },
      })
      const existingMedia = edit.removeMedia || !post.media[0]
        ? null
        : { id: post.media[0].id, kind: post.media[0].kind, mimeType: post.media[0].mimeType, sizeBytes: post.media[0].sizeBytes }
      const createdMedia = newMedia
        ? await db.postMedia.findFirst({ where: { postId: id }, select: { id: true, kind: true, mimeType: true, sizeBytes: true } })
        : null
      return ok({
        post: {
          id, body: text, meta: nextMeta,
          media: createdMedia ?? existingMedia,
        },
      })
    }

    const data: { status?: string; pinned?: boolean; expiresAt?: Date | null } = {}
    switch (action) {
      case "hide":
        data.status = "HIDDEN"
        break
      case "unhide":
        data.status = "VISIBLE"
        break
      case "pin":
        data.pinned = true
        break
      case "unpin":
        data.pinned = false
        break
      case "extend": {
        if (typeof hours !== "number" || !Number.isFinite(hours) || Math.round(hours) <= 0) {
          return fail("Provide the number of hours to extend (1 — 8760), or use permanent.")
        }
        const h = Math.round(hours)
        if (!admin.isSuperAdmin && h > MAX_EXTEND_HOURS) return fail(`Extensions are capped at ${MAX_EXTEND_HOURS} hours; pin permanently instead.`)
        data.expiresAt = new Date(Date.now() + h * 3600_000)
        break
      }
      case "permanent":
        data.expiresAt = null
        data.pinned = true
        break
      default:
        return fail("Unknown moderation action")
    }

    const updated = await db.communityPost.update({ where: { id }, data })
    await db.auditLog.create({
      data: {
        actorId: admin.id, actorEmail: admin.email, action: `post.${action}`,
        entity: "CommunityPost", entityId: id,
        metaJson: JSON.stringify({ ...data, expiresAt: data.expiresAt instanceof Date ? data.expiresAt.toISOString() : data.expiresAt ?? null }),
      },
    })
    return ok({ post: { id: updated.id, pinned: updated.pinned, status: updated.status, expiresAt: updated.expiresAt } })
  } catch (err) {
    return handleError(err)
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireUser(req)
    const { id } = await ctx.params
    const post = await db.communityPost.findUnique({ where: { id }, include: { media: { select: { storagePath: true } } } })
    if (!post) return fail("Post not found", 404)
    const isAdmin = me.role === "ADMIN" || me.isSuperAdmin
    if (post.userId !== me.id && !isAdmin) return fail("You can only delete your own posts", 403)
    await db.communityPost.delete({ where: { id } }) // media rows cascade; files need manual unlink
    for (const m of post.media) await removeMediaFile(m.storagePath)
    if (isAdmin) {
      await db.auditLog.create({
        data: {
          actorId: me.id, actorEmail: me.email, action: "post.delete",
          entity: "CommunityPost", entityId: id,
          metaJson: JSON.stringify({ authorId: post.userId, kind: post.kind, selfDelete: post.userId === me.id }),
        },
      })
    }
    return ok({ deleted: true })
  } catch (err) {
    return handleError(err)
  }
}
