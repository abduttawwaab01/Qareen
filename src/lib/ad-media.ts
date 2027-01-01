// Sponsored ad media helpers. Any http(s) link (or same-origin path) may be
// used for an image or video; no host allowlist and no required extension.

export type AdMediaKind = "image" | "video"
export type AdMediaType = "image" | "video" | null

export function isSafeAdMediaUrl(value: string): boolean {
  const url = value.trim()
  if (!url) return true
  if (/^https?:\/\//i.test(url)) return true
  return url.startsWith("/") && !url.startsWith("//")
}

export function inferAdMediaKind(url: string): AdMediaKind {
  const clean = url.trim().split(/[?#]/)[0].toLowerCase()
  return /\.(mp4|m4v|webm|mov|ogv|ogg|mpg|mpeg|avi|mkv|3gp)$/.test(clean) ? "video" : "image"
}

export function resolveAdMedia(input: { mediaUrl?: string | null; imageUrl?: string | null; mediaType?: string | null }): { url: string | null; kind: AdMediaKind } {
  const url = (input.mediaUrl || input.imageUrl || "").trim() || null
  if (!url) return { url: null, kind: "image" }
  const explicit = input.mediaType === "video" || input.mediaType === "image" ? input.mediaType : null
  return { url, kind: explicit ?? inferAdMediaKind(url) }
}
