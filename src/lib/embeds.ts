// Qareen — social video embed normalizer.
// Allowlist only: never build an iframe from arbitrary user input.
export type EmbedProvider = "youtube" | "tiktok" | "facebook" | "instagram" | "x"

export type NormalizedEmbed = {
  provider: EmbedProvider
  embedUrl: string
  sourceUrl: string
  type: "video"
}

function httpsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== "https:" && u.protocol !== "http:") return null
    u.protocol = "https:"
    return u
  } catch {
    return null
  }
}

function clean(str: string | null | undefined, max: number): string {
  return String(str ?? "").replace(/[<>\"']/g, "").slice(0, max)
}

/** Turn a supported social URL into a stable, embeddable URL. */
export function normalizeEmbed(raw: string): NormalizedEmbed | null {
  const u = httpsUrl(raw)
  if (!u) return null
  const host = u.hostname.toLowerCase().replace(/^www\./, "")
  const sourceUrl = u.toString().slice(0, 2000)

  // YouTube: watch, shorts, live, youtu.be, embed
  if (host === "youtu.be" || host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    let id = ""
    if (host === "youtu.be") id = u.pathname.split("/").filter(Boolean)[0] ?? ""
    else if (u.pathname.startsWith("/embed/")) id = u.pathname.split("/")[2] ?? ""
    else id = u.searchParams.get("v") || u.pathname.split("/").filter(Boolean).pop() || ""
    id = clean(id, 40)
    if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return null
    return { provider: "youtube", embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(id)}`, sourceUrl, type: "video" }
  }

  // TikTok: /@user/video/ID, /v/ID, vm.tiktok.com/ID
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    const parts = u.pathname.split("/").filter(Boolean)
    const id = clean(parts.find((p) => /^\d{6,}$/.test(p)) ?? parts[parts.length - 1], 40)
    if (!id) return null
    return {
      provider: "tiktok",
      embedUrl: `https://www.tiktok.com/embed/v2/${encodeURIComponent(id)}`,
      sourceUrl,
      type: "video",
    }
  }

  // Facebook: public video/reel/watch URLs (embeddability depends on the post's privacy settings)
  if (host === "facebook.com" || host === "fb.com" || host.endsWith(".facebook.com")) {
    if (!/^\/(video|reel|watch|[^/]+\/videos)\b/.test(u.pathname)) return null
    const href = clean(u.toString(), 1200)
    return {
      provider: "facebook",
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(href)}&show_text=0&width=560`,
      sourceUrl,
      type: "video",
    }
  }

  // Instagram reels/posts — optional, often requires public posts
  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    const parts = u.pathname.split("/").filter(Boolean)
    if (!["p", "reel", "reels", "tv"].includes(parts[0] ?? "")) return null
    const id = clean(parts[1] ?? "", 80)
    if (!id) return null
    return { provider: "instagram", embedUrl: `https://www.instagram.com/p/${encodeURIComponent(id)}/embed/`, sourceUrl, type: "video" }
  }

  // X/Twitter statuses
  if (host === "x.com" || host === "twitter.com") {
    const parts = u.pathname.split("/").filter(Boolean)
    if (parts[1] !== "status" || !/^\d+$/.test(parts[2] ?? "")) return null
    const id = clean(parts[2], 40)
    return { provider: "x", embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${encodeURIComponent(id)}`, sourceUrl, type: "video" }
  }

  return null
}

export function isEmbedProvider(value: string | null | undefined): value is EmbedProvider {
  return !!value && ["youtube", "tiktok", "facebook", "instagram", "x"].includes(value)
}
