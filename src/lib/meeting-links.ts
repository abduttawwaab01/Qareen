// Meeting link validation and in-app embedding guidance.
// Verified against live response headers: Google Meet and Zoho Meeting send
// X-Frame-Options: SAMEORIGIN (cannot be embedded in Qareen's iframe);
// meet.jit.si, Zoom's /wc/join web client, and YouTube embeds can render in-app.
// Every external link always remains joinable outside Qareen in a new tab.

export type MeetingProvider = "meet" | "zoom" | "zoho" | "teams" | "jitsi" | "youtube" | "other"

const PRIVATE_HOST = /(^localhost$|^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^169\.254\.|^0\.|\.local$|^\\[?::1\\]?$)/i

export function safeMeetingUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const s = raw.trim().replace(/[<>]/g, "")
  if (!s || s.length > 1000) return null
  let u: URL
  try {
    u = new URL(s)
  } catch {
    return null
  }
  if (u.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && u.protocol === "http:")) return null
  if (!u.hostname || PRIVATE_HOST.test(u.hostname)) return null
  return u.toString()
}

export function detectMeetingProvider(url: string): MeetingProvider {
  try {
    const h = new URL(url).hostname.toLowerCase()
    if (h.includes("meet.google.com")) return "meet"
    if (h.includes("zoom.us") || h.includes("zoom.com")) return "zoom"
    if (h.includes("zoho.com") || h.includes("zoho.eu") || h.includes("zoho.in")) return "zoho"
    if (h.includes("teams.microsoft.com") || h.includes("lync.com")) return "teams"
    if (h.includes("jit.si") || h.includes("jitsi")) return "jitsi"
    if (h.includes("youtube.com") || h.includes("youtu.be")) return "youtube"
  } catch {
    /* fall through */
  }
  return "other"
}

export const PROVIDER_LABEL: Record<MeetingProvider, string> = {
  meet: "Google Meet",
  zoom: "Zoom",
  zoho: "Zoho Meeting",
  teams: "Microsoft Teams",
  jitsi: "Jitsi",
  youtube: "YouTube",
  other: "External meeting",
}

/** Returns an iframe-capable URL plus an honest note about third-party limits. */
export function inAppEmbed(joinUrl: string, embedUrl?: string | null): { url: string; canEmbed: boolean; note: string; provider: MeetingProvider } {
  const provider = detectMeetingProvider(joinUrl)
  if (embedUrl) {
    return { url: embedUrl, canEmbed: true, provider, note: "In-app room — camera and microphone work right here in Qareen." }
  }
  switch (provider) {
    case "jitsi":
      return { url: joinUrl, canEmbed: true, provider, note: "Jitsi embeds fully in Qareen." }
    case "zoom": {
      const webJoin = joinUrl.replace(/^https:\/\/(?:[\w-]+\.)?zoom\.us\/j\//i, "https://zoom.us/wc/join/")
      return {
        url: webJoin,
        canEmbed: true,
        provider,
        note: "Zoom's web join can appear in-app; you may still be asked to sign in or open the Zoom app. The external link always works too.",
      }
    }
    case "youtube": {
      try {
        const u = new URL(joinUrl)
        const id = u.hostname.includes("youtu.be") ? u.pathname.slice(1) : u.searchParams.get("v") || u.pathname.split("/").pop()
        if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
          return { url: `https://www.youtube-nocookie.com/embed/${id}`, canEmbed: true, provider, note: "Livestream plays in-app." }
        }
      } catch {
        /* fall through */
      }
      return { url: joinUrl, canEmbed: true, provider, note: "Trying to show this livestream in-app." }
    }
    case "meet":
    case "zoho":
    case "teams":
      return {
        url: joinUrl,
        canEmbed: false,
        provider,
        note: `${PROVIDER_LABEL[provider]} blocks embedding in other apps (X-Frame-Options: SAMEORIGIN). If the frame stays blank, use "Open in ${PROVIDER_LABEL[provider]} ↗" — it is the exact same meeting link. Ask the host to add an in-app Jitsi room for full in-app joining.`,
      }
    default:
      return { url: joinUrl, canEmbed: true, provider, note: "Trying to show this link inside Qareen. If the host blocks embedding, open it in a new tab instead." }
  }
}
