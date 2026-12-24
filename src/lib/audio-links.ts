// Safe external audio links & podcast RSS parsing for super-admin reciters.
// Only public http(s) URLs are accepted (no private networks, no javascript:).
// Podcast feeds are parsed from their <enclosure> / <media:content> audio
// enclosures — streaming-service web pages (Spotify, Apple, YouTube) do not
// expose playable audio files and are rejected with a clear message.

export type PodcastEpisode = {
  title: string
  audioUrl: string
  sourceUrl: string | null
  episodeGuid: string | null
  durationSec: number | null
}

const PRIVATE_HOST = /(^localhost$|^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^169\.254\.|^0\.|\.local$|^\[?::1\]?$)/i
const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)(\?|#|$)/i
const KNOWN_AUDIO_HOSTS = [
  "everyayah.com", "audio.qurancdn.com", "podcasts.qurancentral.com",
  "cdn.mp3quran.net", "archive.org", "ia800", "ia900", "soundhelix.com",
]
const NON_DIRECT_HOSTS = ["spotify.com", "open.spotify.com", "music.apple.com", "podcasts.apple.com", "youtube.com", "youtu.be", "soundcloud.com"]

export function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 2000) return null
  let u: URL
  try {
    u = new URL(trimmed)
  } catch {
    return null
  }
  if (u.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && u.protocol === "http:")) return null
  if (!u.hostname || PRIVATE_HOST.test(u.hostname)) return null
  return u.toString()
}

export function isDirectAudioUrl(raw: unknown): boolean {
  const u = safeHttpUrl(raw)
  if (!u) return false
  const parsed = new URL(u)
  if (NON_DIRECT_HOSTS.some((h) => parsed.hostname === h || parsed.hostname.endsWith("." + h))) return false
  return AUDIO_EXT.test(parsed.pathname) || KNOWN_AUDIO_HOSTS.some((h) => parsed.hostname === h || parsed.hostname.endsWith("." + h))
}

export function isPodcastFeedUrl(raw: unknown): boolean {
  const u = safeHttpUrl(raw)
  if (!u) return false
  const parsed = new URL(u)
  return /\.(xml|rss)(\?|#|$)/i.test(parsed.pathname) || /(^|\/)(feed|rss|podcast|podcasts)(\/|$)/i.test(parsed.pathname)
}

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .trim()
}

function tag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i").exec(block)
  return m ? decodeXml(m[1]) : null
}

function parseDuration(raw: string | null): number | null {
  if (!raw) return null
  const parts = raw.split(":").map(Number)
  if (parts.some((n) => !Number.isFinite(n))) return null
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1])
  if (parts.length === 1) return Math.round(parts[0])
  return null
}

/** Parse a podcast RSS/Atom feed into playable audio episodes (max 60). */
export function parsePodcastFeed(xml: string): { title: string | null; episodes: PodcastEpisode[] } {
  const channel = /<channel[\s>][\s\S]*?<\/channel>/i.exec(xml)?.[0] ?? xml
  const title = tag(channel, "title")
  const blocks = channel.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []
  const episodes: PodcastEpisode[] = []
  for (const block of blocks.slice(0, 60)) {
    const enclosure = /<enclosure\b([^>]*)>/i.exec(block)?.[1] ?? ""
    const media = /<media:content\b([^>]*)>/i.exec(block)?.[1] ?? ""
    const attr = (attrs: string, key: string) => new RegExp(`\\b${key}=["']([^"']+)["']`, "i").exec(attrs)?.[1] ?? null
    const rawUrl = attr(enclosure, "url") || attr(media, "url")
    const type = attr(enclosure, "type") || attr(media, "type") || ""
    const audioUrl = safeHttpUrl(rawUrl)
    if (!audioUrl || (type && !/^audio\//i.test(type) && !isDirectAudioUrl(audioUrl))) continue
    const epTitle = tag(block, "title") || "Episode"
    episodes.push({
      title: epTitle.slice(0, 200),
      audioUrl,
      sourceUrl: safeHttpUrl(tag(block, "link")),
      episodeGuid: (tag(block, "guid") || tag(block, "id") || audioUrl).slice(0, 500),
      durationSec: parseDuration(tag(block, "duration") || tag(block, "itunes:duration") || attr(enclosure, "duration")),
    })
  }
  return { title, episodes }
}

/** Expand SSS / AAA placeholders in a custom reciter template. */
export function expandAudioTemplate(template: string, surahId: number, ayahNumber?: number): string | null {
  const pad3 = (n: number) => String(n).padStart(3, "0")
  let out = template.replace(/SSS/g, pad3(surahId))
  if (ayahNumber) out = out.replace(/AAA/g, pad3(ayahNumber))
  return safeHttpUrl(out.replace(/AAA/g, pad3(ayahNumber ?? 1)))
}
