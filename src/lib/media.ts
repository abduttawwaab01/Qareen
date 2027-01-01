// Qareen — media storage.
// Production (Vercel): Vercel Blob. Development fallback: local disk under db/media.
// Media is always served through authenticated API routes (never public-static).
import { del, get, put } from "@vercel/blob"
import { promises as fs } from "fs"
import path from "path"
import crypto from "crypto"

export const MEDIA_DIR = path.join(process.cwd(), "db", "media")
export const MAX_MEDIA_BYTES = 15 * 1024 * 1024 // 15 MB
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024 // 6 MB

const EXT_FOR: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "video/webm": "webm",
  "video/mp4": "mp4",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
}

export const ACCEPTED_MIME_HINT =
  "audio/*, video/*, image/*"

export type MediaKind = "audio" | "video" | "image"

function safeExtFromMime(mime: string): string | null {
  const bare = (mime || "").split(";")[0].trim().toLowerCase()
  if (EXT_FOR[bare]) return EXT_FOR[bare]
  const subtype = bare.split("/")[1] || ""
  // keep only safe filename chars from subtype (e.g. x-m4a, mp4, quicktime)
  const clean = subtype.replace(/[^a-z0-9]/g, "").slice(0, 10)
  return clean || null
}

export function mediaKindFor(mime: string): MediaKind | null {
  if (!mime) return null
  const bare = mime.split(";")[0].trim().toLowerCase()
  if (bare.startsWith("image/")) return "image"
  if (bare.startsWith("audio/")) return "audio"
  if (bare.startsWith("video/")) return "video"
  return null
}

export function mediaExtFor(mime: string): string | null {
  return safeExtFromMime(mime)
}

function isBlobUrl(value: string): boolean {
  return /^https?:\/\//i.test(value)
}

function isLocalPath(value: string): boolean {
  const resolved = path.resolve(value)
  return resolved.startsWith(path.resolve(MEDIA_DIR))
}

async function ensureMediaDir(): Promise<void> {
  await fs.mkdir(MEDIA_DIR, { recursive: true })
}

export async function saveMediaFile(buf: Buffer, mime: string): Promise<string> {
  const ext = mediaExtFor(mime) ?? "bin"
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(8).toString("hex")}.${ext}`

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    // Use private access: this app proxies media through authenticated API routes.
    // Public access fails on Vercel Blob stores configured as private.
    const blob = await put(`qareen/media/${name}`, buf, {
      access: "private",
      contentType: mime || "application/octet-stream",
      addRandomSuffix: false,
    })
    return blob.url
  }

  // Serverless deployments have no persistent/shared filesystem. Fail loudly
  // instead of saving a database row whose file disappears after the request.
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) {
    throw new Error("Media storage is not configured (BLOB_READ_WRITE_TOKEN is missing). Add a Vercel Blob token before uploading images or videos.")
  }

  // Local dev fallback (no persistent FS on Vercel).
  await ensureMediaDir()
  const abs = path.join(MEDIA_DIR, name)
  await fs.writeFile(abs, buf)
  return abs
}

export async function removeMediaFile(storagePath: string): Promise<void> {
  try {
    if (!storagePath) return
    if (isBlobUrl(storagePath)) {
      if (process.env.BLOB_READ_WRITE_TOKEN) await del(storagePath)
      return
    }
    const resolved = path.resolve(storagePath)
    if (!isLocalPath(resolved)) return
    await fs.unlink(resolved).catch(() => {})
  } catch {
    /* best-effort cleanup */
  }
}

function parseRange(range: string | null, size: number): { start: number; end: number } | null {
  if (!range) return null
  const m = /^bytes=(\d*)-(\d*)$/i.exec(range.trim())
  if (!m) return null
  const a = m[1] === "" ? null : Number(m[1])
  const b = m[2] === "" ? null : Number(m[2])
  if (a === null && b === null) return null
  let start = 0
  let end = size - 1
  if (a === null) {
    const suffix = Math.min(b ?? 0, size)
    start = Math.max(0, size - suffix)
  } else {
    start = a
    end = b ?? end
  }
  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || end < start || start >= size) return null
  return { start, end: Math.min(end, size - 1) }
}

async function localFileResponse(
  storagePath: string,
  mimeType: string,
  req: Request,
  cacheControl: string,
): Promise<Response | null> {
  const resolved = path.resolve(storagePath)
  if (!isLocalPath(resolved)) return null
  let stat
  try {
    stat = await fs.stat(resolved)
  } catch {
    return null
  }
  const total = stat.size
  const range = parseRange(req.headers.get("range"), total)
  const headers: Record<string, string> = {
    "Content-Type": mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    "Content-Disposition": "inline",
  }
  if (range) {
    const { start, end } = range
    const buf = await fs.readFile(resolved)
    headers["Content-Range"] = `bytes ${start}-${end}/${total}`
    headers["Content-Length"] = String(end - start + 1)
    return new Response(new Uint8Array(buf.subarray(start, end + 1)), { status: 206, headers })
  }
  const buf = await fs.readFile(resolved)
  headers["Content-Length"] = String(buf.length)
  return new Response(new Uint8Array(buf), { headers })
}

export async function readMediaResponse(
  storagePath: string,
  mimeType: string,
  req: Request,
  cacheControl = "private, max-age=600",
): Promise<Response | null> {
  try {
    if (!storagePath) return null

    if (isBlobUrl(storagePath)) {
      // Proxy through the API so auth/visibility checks remain authoritative.
      // Private Blob stores require the SDK's authenticated `get`, not a plain fetch.
      const headers: Record<string, string> = {}
      const range = req.headers.get("range")
      if (range) headers.range = range
      const upstream = await get(storagePath, { access: "private", headers, useCache: false })
      if (!upstream) return null
      const out: Record<string, string> = {
        "Content-Type": upstream.headers.get("content-type") || mimeType,
        "Accept-Ranges": "bytes",
        "Cache-Control": cacheControl,
        "Content-Disposition": "inline",
      }
      const len = upstream.headers.get("content-length")
      const cr = upstream.headers.get("content-range")
      if (len) out["Content-Length"] = len
      if (cr) out["Content-Range"] = cr
      return new Response(upstream.stream, { status: upstream.headers.get("content-range") ? 206 : 200, headers: out })
    }

    return await localFileResponse(storagePath, mimeType, req, cacheControl)
  } catch (err) {
    console.error("[qareen-media] read failed", err instanceof Error ? err.message : String(err))
    return null
  }
}
