// Qareen — server-side Web Push (VAPID). Used by the dispatch scheduler and
// the "send test notification" endpoint. Node runtime only.
import { sendNotification, setVapidDetails } from "web-push"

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

export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
}

export function pushPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null
}

export async function sendPush(targets: PushTarget[], payload: PushPayload): Promise<PushSendResult> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) throw new Error("Device notifications are not configured on this server yet.")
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
