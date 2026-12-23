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
  certificate: {
    enabled: boolean
    orgName: string
    ceoName: string
    ceoTitle: string
    signerName: string
    signerTitle: string
    signatureUrl: string
    footerNote: string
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
  certificate: {
    enabled: true,
    orgName: "Qareen",
    ceoName: "",
    ceoTitle: "CEO",
    signerName: "",
    signerTitle: "Director",
    signatureUrl: "",
    footerNote: "Awarded for sincere dedication to the Qur'an.",
  },
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback
}

function str(v: unknown, fallback: string, max: number): string {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : fallback
}

export function sanitizeSettings(raw: unknown, opts?: { superAdmin?: boolean }): AppSettings {
  const superAdmin = !!opts?.superAdmin
  const r = isObject(raw) ? raw : {}
  const f = isObject(r.features) ? r.features : {}
  const l = isObject(r.limits) ? r.limits : {}
  const c = isObject(r.contact) ? r.contact : {}
  const cert = isObject(r.certificate) ? r.certificate : {}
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
  const maxUpload = superAdmin ? 100000 : 100
  const maxPostHours = superAdmin ? 876000 : 72
  const maxActive = superAdmin ? 100000 : 100
  return {
    features,
    limits: {
      maxUploadMb: num(l.maxUploadMb, d.limits.maxUploadMb, 1, maxUpload),
      maxPostHours: num(l.maxPostHours, d.limits.maxPostHours, 1, maxPostHours),
      maxActiveUploadsPerUser: num(l.maxActiveUploadsPerUser, d.limits.maxActiveUploadsPerUser, 1, maxActive),
      feedAdEveryNPosts: num(l.feedAdEveryNPosts, d.limits.feedAdEveryNPosts, 2, 20),
    },
    contact: {
      superAdminEmail: typeof c.superAdminEmail === "string" && c.superAdminEmail.includes("@") ? c.superAdminEmail.slice(0, 200) : d.contact.superAdminEmail,
    },
    certificate: {
      enabled: typeof cert.enabled === "boolean" ? cert.enabled : d.certificate.enabled,
      orgName: str(cert.orgName, d.certificate.orgName, 120),
      ceoName: typeof cert.ceoName === "string" ? cert.ceoName.trim().slice(0, 120) : d.certificate.ceoName,
      ceoTitle: str(cert.ceoTitle, d.certificate.ceoTitle, 80),
      signerName: typeof cert.signerName === "string" ? cert.signerName.trim().slice(0, 120) : d.certificate.signerName,
      signerTitle: str(cert.signerTitle, d.certificate.signerTitle, 80),
      signatureUrl: typeof cert.signatureUrl === "string" ? cert.signatureUrl.trim().slice(0, 2000) : d.certificate.signatureUrl,
      footerNote: str(cert.footerNote, d.certificate.footerNote, 240),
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

export async function saveSettings(value: unknown, updatedBy: string | null, opts?: { superAdmin?: boolean }): Promise<AppSettings> {
  const clean = sanitizeSettings(value, opts)
  await db.appSetting.upsert({
    where: { key: "main" },
    create: { key: "main", valueJson: JSON.stringify(clean), updatedBy },
    update: { valueJson: JSON.stringify(clean), updatedBy },
  })
  return clean
}
