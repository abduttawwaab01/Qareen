// Qareen — server-side Web Push (VAPID). Used by the dispatch scheduler and
// the "send test notification" endpoint. Node runtime only.
//
// Keys come from Vercel environment variables when present (preferred). When
// they are not configured, a VAPID key pair is generated once on first use and
// kept in AppSetting ("push.vapid") so device notifications still work without
// extra deployment steps. The dispatch cron secret follows the same rule
// ("push.cron") unless CRON_SECRET is set in the environment.
import { randomBytes } from "node:crypto"
import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push"
import { db } from "@/lib/db"

export type PushPayload = {
  title: string
  body: string
  url: string
  tag: string
  kind?: string
  occurrenceKey?: string
}

export type PushTarget = { endpoint: string; p256dh: string; auth: string }

export type PushSendResult = {
  sent: number
  failed: number
  /** Endpoints the push service says no longer exist (404/410) — prune them. */
  gone: string[]
}

type VapidSetting = { publicKey?: string; privateKey?: string }
type CronSetting = { secret?: string }

async function readSetting<T extends object>(key: string): Promise<T> {
  const row = await db.appSetting.findUnique({ where: { key } })
  if (!row) return {} as T
  try {
    const parsed = JSON.parse(row.valueJson || "{}")
    return parsed && typeof parsed === "object" ? (parsed as T) : ({} as T)
  } catch {
    return {} as T
  }
}

/** VAPID keys: env first, then the persisted DB pair, else generate + store. */
export async function getPushKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const envPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const envPrivate = process.env.VAPID_PRIVATE_KEY
  if (envPublic && envPrivate) return { publicKey: envPublic, privateKey: envPrivate }

  const existing = await readSetting<VapidSetting>("push.vapid")
  if (existing.publicKey && existing.privateKey) {
    return { publicKey: existing.publicKey, privateKey: existing.privateKey }
  }
  const generated = generateVAPIDKeys()
  await db.appSetting.upsert({
    where: { key: "push.vapid" },
    create: { key: "push.vapid", valueJson: JSON.stringify(generated) },
    update: { valueJson: JSON.stringify(generated) },
  })
  // Another request may have won a race; use whatever is stored now.
  const stored = await readSetting<VapidSetting>("push.vapid")
  if (stored.publicKey && stored.privateKey) {
    return { publicKey: stored.publicKey, privateKey: stored.privateKey }
  }
  return { publicKey: generated.publicKey, privateKey: generated.privateKey }
}

export async function pushConfigured(): Promise<boolean> {
  try {
    await getPushKeys()
    return true
  } catch {
    return false
  }
}

/** Shared secret for the external reminder pinger (env CRON_SECRET, else DB). */
export async function getCronSecret(): Promise<string | null> {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET
  try {
    const existing = await readSetting<CronSetting>("push.cron")
    if (existing.secret) return existing.secret
    const generated = randomBytes(32).toString("hex")
    await db.appSetting.upsert({
      where: { key: "push.cron" },
      create: { key: "push.cron", valueJson: JSON.stringify({ secret: generated }) },
      update: { valueJson: JSON.stringify({ secret: generated }) },
    })
    const stored = await readSetting<CronSetting>("push.cron")
    return stored.secret || generated
  } catch {
    return null
  }
}

export async function sendPush(targets: PushTarget[], payload: PushPayload): Promise<PushSendResult> {
  const { publicKey, privateKey } = await getPushKeys()
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@qareen.app", publicKey, privateKey)
  const body = JSON.stringify(payload)
  const result: PushSendResult = { sent: 0, failed: 0, gone: [] }
  await Promise.all(
    targets.map(async (t) => {
      try {
        await sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          body,
          { TTL: 3600, urgency: "normal" },
        )
        result.sent += 1
      } catch (err) {
        const status = (err as { statusCode?: number })?.statusCode
        if (status === 404 || status === 410) {
          result.gone.push(t.endpoint)
        } else {
          result.failed += 1
          console.warn("[qareen-push] send failed", status ?? (err instanceof Error ? err.message : "unknown"))
        }
      }
    }),
  )
  return result
}
