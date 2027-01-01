// Qareen — browser Web Push: service-worker registration and the push
// subscription helpers the Reminders page and the in-app scheduler use.
// Client-only; every call degrades to a no-op when the browser lacks support
// (e.g. iOS Safari without the PWA installed to the Home Screen).

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  )
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported"
  return Notification.permission
}

/** The device's IANA time zone (reminders follow the configuring device). */
export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

/** Register the app's service worker; resolves once it is active. */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" })
    await navigator.serviceWorker.ready
    return reg
  } catch (e) {
    console.warn("[qareen-push] service worker registration failed", e)
    return null
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/")
  const raw = atob(base64)
  const output = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; ++i) output[i] = raw.charCodeAt(i)
  return output
}

export type PushSubscriptionParts = { endpoint: string; p256dh: string; auth: string }

/** Ask for notification permission while the click gesture is still active. */
export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported"
  if (Notification.permission !== "default") return Notification.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return Notification.permission
  }
}

/** Ask for permission and subscribe this browser; resolves null when the user
 *  declines. Reuses the existing subscription when there is one. Permission is
 *  requested before any network await so the browser keeps the click gesture. */
export async function subscribeToPush(opts?: { requestPermission?: boolean }): Promise<PushSubscriptionParts | null> {
  if (!pushSupported()) return null
  if (notificationPermission() !== "granted") {
    if (opts?.requestPermission === false) return null
    const permission = await requestNotificationPermission()
    if (permission !== "granted") return null
  }
  const cfg = await fetch("/api/push/config", { credentials: "same-origin" }).then((r) => r.json()).catch(() => null)
  const key = cfg?.data?.publicKey as string | null | undefined
  if (!key) throw new Error("Device notifications are not configured on this server yet.")
  const reg = await registerServiceWorker()
  if (!reg) return null
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) })
  }
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error("The browser did not return a complete push subscription.")
  }
  return { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth }
}

/** The browser's current push subscription, or null. */
export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const reg = await registerServiceWorker().catch(() => null)
  if (!reg) return null
  try {
    return await reg.pushManager.getSubscription()
  } catch {
    return null
  }
}

/** Unsubscribe locally; resolves the endpoint that was removed, if any. */
export async function unsubscribeFromPush(): Promise<string | null> {
  const sub = await currentPushSubscription()
  if (!sub) return null
  const endpoint = sub.endpoint
  try {
    await sub.unsubscribe()
  } catch { /* already gone */ }
  return endpoint
}

/** Show a notification through the service worker when possible (the same
 *  surface real pushes use), falling back to a page Notification. */
export async function showAppNotification(title: string, body: string, tag: string, url: string): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return false
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration().catch(() => null) : null
  const options: NotificationOptions = {
    body,
    tag,
    icon: "/qareen-icon.svg",
    badge: "/qareen-icon.svg",
    data: { url },
  }
  if (reg) {
    await reg.showNotification(title, options)
    return true
  }
  try {
    new Notification(title, options)
    return true
  } catch {
    return false
  }
}
