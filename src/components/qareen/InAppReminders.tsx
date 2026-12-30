'use client'

// Qareen reminder runtime — mounted once in the app shell.
//  1. Registers the service worker and routes notification taps into the SPA.
//  2. Runs an in-app scheduler (every 30s while the app/PWA is open) using the
//     same due math as the server dispatch: timezone-aware, day-of-week aware,
//     quiet-hour deferral, 30-minute grace window. It shows the notification
//     through the service worker when permission is granted (a toast fallback
//     otherwise) and acknowledges it so the server push is not duplicated.
import { useEffect } from 'react'
import { toast } from 'sonner'
import { apiGet, apiPost } from './api'
import { useSession } from './store'
import {
  deviceTimezone,
  notificationPermission,
  registerServiceWorker,
  showAppNotification,
} from '@/lib/push-client'
import { alreadySentForDue, copyFor, parseDays, reminderDue, safeTimezone } from '@/lib/reminder-schedule'

type ReminderRow = {
  kind: string
  timeOfDay: string
  days: string
  enabled: boolean
  quietStart: string
  quietEnd: string
  timezone?: string
  lastSentAt?: string | null
}

const FIRED_PREFIX = 'qareen:reminder-fired:'

function firedKey(kind: string, occurrenceKey: string) {
  return `${FIRED_PREFIX}${kind}:${occurrenceKey}`
}
function wasFired(kind: string, occurrenceKey: string): boolean {
  try {
    return localStorage.getItem(firedKey(kind, occurrenceKey)) === '1'
  } catch {
    return false
  }
}
function markFired(kind: string, occurrenceKey: string) {
  try {
    localStorage.setItem(firedKey(kind, occurrenceKey), '1')
  } catch {
    /* storage unavailable */
  }
}

export function ReminderRuntime() {
  const user = useSession((s) => s.user)

  // Service worker + notification tap/message routing (all visitors, so the
  // PWA is ready before the user signs in or enables notifications).
  useEffect(() => {
    void registerServiceWorker()
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const onMessage = (event: MessageEvent) => {
      const msg = event.data || {}
      if (msg.type === 'qareen:navigate' && typeof msg.url === 'string') {
        const hashIdx = msg.url.indexOf('#')
        window.location.hash = hashIdx >= 0 ? msg.url.slice(hashIdx) : '#/dashboard'
      }
      if (msg.type === 'qareen:push' && msg.data?.kind && msg.data?.occurrenceKey) {
        // A server push was already shown by the SW — remember it so the
        // in-app scheduler doesn't repeat it during this due window.
        markFired(String(msg.data.kind), String(msg.data.occurrenceKey))
      }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])

  // In-app scheduler while signed in.
  useEffect(() => {
    if (!user || user.role === 'GUEST') return
    let stopped = false
    let running = false

    async function tick() {
      if (running || stopped) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        // Still run while hidden (background tabs get throttled to ~1/min by
        // the browser, which is well inside the 30-minute grace window).
      }
      running = true
      try {
        const data = await apiGet<{ reminders: ReminderRow[] }>('/reminders')
        if (stopped) return
        const now = new Date()
        const deviceTz = deviceTimezone()
        for (const r of data.reminders) {
          if (!r.enabled) continue
          const spec = {
            timeOfDay: r.timeOfDay,
            days: parseDays(r.days),
            quietStart: r.quietStart,
            quietEnd: r.quietEnd,
            timezone: safeTimezone(r.timezone || deviceTz),
          }
          const info = reminderDue(spec, now)
          if (!info.due || !info.occurrenceKey) continue
          if (wasFired(r.kind, info.occurrenceKey)) continue
          // Server already delivered this occurrence (push dispatch updated
          // lastSentAt) — don't notify twice.
          if (alreadySentForDue(r.lastSentAt, spec, now)) {
            markFired(r.kind, info.occurrenceKey)
            continue
          }
          const copy = copyFor(r.kind)
          const tag = `qareen-${r.kind}-${info.occurrenceKey}`
          let shown = false
          if (notificationPermission() === 'granted') {
            shown = await showAppNotification(copy.title, copy.body, tag, copy.url).catch(() => false)
          }
          if (!shown) {
            toast(copy.title, { description: copy.body, duration: 8000 })
          }
          markFired(r.kind, info.occurrenceKey)
          if (shown) {
            await apiPost('/push/ack', { kind: r.kind }).catch(() => {})
          }
        }
      } catch {
        /* offline / transient — retry on next tick */
      } finally {
        running = false
      }
    }

    const first = window.setTimeout(() => void tick(), 1200)
    const interval = window.setInterval(() => void tick(), 30_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    return () => {
      stopped = true
      window.clearTimeout(first)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [user])

  return null
}
