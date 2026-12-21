// Qareen — admin-managed application settings.
// Every limit/flag has a safe default so the app works before an admin touches anything.
import { db } from "@/lib/db"
import { cache } from "react"

export type AppSettings = {
  features: {
    community: boolean
    communityEmbeds: boolean
    uploads: boolean
    adsEnabled: boolean
    liveClasses: boolean
    leaderboardAds: boolean
    [key: string]: boolean
  }
  limits: {
    maxUploadMb: number
    maxPostHours: number
    maxActiveUploadsPerUser: number
    feedAdEveryNPosts: number
  }
  contact: {
    superAdminEmail: string
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  features: {
    community: true,
    communityEmbeds: true,
    uploads: true,
    adsEnabled: false, // free-first: admin opts in
    liveClasses: true,
    leaderboardAds: false,
  },
  limits: {
    maxUploadMb: 15,
    maxPostHours: 72,
    maxActiveUploadsPerUser: 1,
    feedAdEveryNPosts: 6,
  },
  contact: {
    superAdminEmail: "admin@skoolar.org",
  },
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback
}

export function sanitizeSettings(raw: unknown): AppSettings {
  const r = isObject(raw) ? raw : {}
  const f = isObject(r.features) ? r.features : {}
  const l = isObject(r.limits) ? r.limits : {}
  const c = isObject(r.contact) ? r.contact : {}
  const d = DEFAULT_SETTINGS
  const features: AppSettings["features"] = {
    community: typeof f.community === "boolean" ? f.community : d.features.community,
    communityEmbeds: typeof f.communityEmbeds === "boolean" ? f.communityEmbeds : d.features.communityEmbeds,
    uploads: typeof f.uploads === "boolean" ? f.uploads : d.features.uploads,
    adsEnabled: typeof f.adsEnabled === "boolean" ? f.adsEnabled : d.features.adsEnabled,
    liveClasses: typeof f.liveClasses === "boolean" ? f.liveClasses : d.features.liveClasses,
    leaderboardAds: typeof f.leaderboardAds === "boolean" ? f.leaderboardAds : d.features.leaderboardAds,
  }
  // Super-admin can add/remove custom feature flags (boolean toggles).
  for (const [k, v] of Object.entries(f)) {
    if (k in features) continue
    if (!/^[a-zA-Z0-9_.-]{1,48}$/.test(k)) continue
    if (typeof v === "boolean") features[k] = v
  }
  return {
    features,
    limits: {
      maxUploadMb: num(l.maxUploadMb, d.limits.maxUploadMb, 1, 100),
      maxPostHours: num(l.maxPostHours, d.limits.maxPostHours, 1, 72),
      maxActiveUploadsPerUser: num(l.maxActiveUploadsPerUser, d.limits.maxActiveUploadsPerUser, 1, 100),
      feedAdEveryNPosts: num(l.feedAdEveryNPosts, d.limits.feedAdEveryNPosts, 2, 20),
    },
    contact: {
      superAdminEmail: typeof c.superAdminEmail === "string" && c.superAdminEmail.includes("@") ? c.superAdminEmail.slice(0, 200) : d.contact.superAdminEmail,
    },
  }
}

export const getSettings = cache(async (): Promise<AppSettings> => {
  try {
    const row = await db.appSetting.findUnique({ where: { key: "main" } })
    return sanitizeSettings(row ? JSON.parse(row.valueJson || "{}") : {})
  } catch {
    return DEFAULT_SETTINGS
  }
})

export async function saveSettings(value: unknown, updatedBy: string | null): Promise<AppSettings> {
  const clean = sanitizeSettings(value)
  await db.appSetting.upsert({
    where: { key: "main" },
    create: { key: "main", valueJson: JSON.stringify(clean), updatedBy },
    update: { valueJson: JSON.stringify(clean), updatedBy },
  })
  return clean
}
