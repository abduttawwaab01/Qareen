/* Qareen service worker — device reminders over Web Push.
 *
 * Dependency-free and self-contained: shows the reminder notification when a
 * push arrives, opens (or focuses) the app on tap, re-subscribes when the
 * push service rotates the subscription, and tells open pages about received
 * pushes (used by tests and the in-app scheduler).
 */

self.addEventListener("install", () => { self.skipWaiting() })
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()) })

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/")
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; ++i) output[i] = raw.charCodeAt(i)
  return output
}

// The push service rotated or dropped the subscription — renew it with this
// account (session cookie rides along; best effort).
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    try {
      const cfg = await fetch("/api/push/config", { credentials: "same-origin" })
      const json = await cfg.json()
      const publicKey = json && json.data && json.data.publicKey
      if (!publicKey) return
      const sub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      })
      const payload = sub.toJSON()
      await fetch("/api/push/subscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: payload.endpoint,
          p256dh: payload.keys && payload.keys.p256dh,
          auth: payload.keys && payload.keys.auth,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      })
    } catch (e) { /* best effort */ }
  })())
})

self.addEventListener("push", (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch (e) { data = {} }
  const url = data.url || "/#/dashboard"
  event.waitUntil((async () => {
    try {
      const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
      for (const client of list) client.postMessage({ type: "qareen:push", data })
    } catch (e) { /* no open windows */ }
    await self.registration.showNotification(data.title || "Qareen", {
      body: data.body || "",
      icon: "/qareen-icon.svg",
      badge: "/qareen-icon.svg",
      tag: data.tag || "qareen-reminder",
      data: { url, kind: data.kind || "", occurrenceKey: data.occurrenceKey || "" },
    })
  })())
})

// Tap: focus an open window and route it there (hash SPA), or open the app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || "/#/dashboard"
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
    for (const client of list) {
      try {
        if (new URL(client.url).origin === self.location.origin) {
          client.postMessage({ type: "qareen:navigate", url })
          return client.focus()
        }
      } catch (e) { /* not our window */ }
    }
    return self.clients.openWindow(url)
  })())
})
