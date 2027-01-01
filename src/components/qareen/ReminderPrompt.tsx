'use client'

// Gentle first-open / post-registration reminder prompt.
// Informs members about daily Qur'an + Hifz reminders, asks to enable browser
// notifications, and immediately activates reading at 7:00 AM and Hifz at
// 9:00 AM (their local time zone) when they say yes.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { apiGet, apiPost } from './api'
import { useSession } from './store'
import { useRouter } from './router'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  currentPushSubscription,
  deviceTimezone,
  notificationPermission,
  pushSupported,
  requestNotificationPermission,
  subscribeToPush,
} from '@/lib/push-client'
import { defaultReminderTime, formatReminderTimeLabel } from '@/lib/reminder-defaults'

const KEY_PREFIX = 'qareen:reminder-onboarding-v1:'
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000

type Decision = { decision: 'enabled' | 'dismissed'; at: number }
type Stage = 'closed' | 'ask' | 'busy' | 'done'
type PushStatus = 'on' | 'in-app' | 'denied' | 'unsupported'

function keyFor(userId: string) {
  return `${KEY_PREFIX}${userId}`
}
function readDecision(userId: string): Decision | null {
  try {
    const raw = JSON.parse(localStorage.getItem(keyFor(userId)) || 'null') as Decision | null
    return raw && typeof raw.at === 'number' && (raw.decision === 'enabled' || raw.decision === 'dismissed') ? raw : null
  } catch {
    return null
  }
}
function writeDecision(userId: string, decision: Decision) {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(decision))
  } catch {
    /* storage unavailable — prompt will simply reappear next time */
  }
}

export function ReminderPrompt() {
  const { user, ready } = useSession()
  const { navigate } = useRouter()
  const [stage, setStage] = useState<Stage>('closed')
  const [pushStatus, setPushStatus] = useState<PushStatus>('in-app')

  useEffect(() => {
    if (!ready || !user || user.role === 'GUEST') return
    const existing = readDecision(user.id)
    if (existing?.decision === 'enabled') return
    if (existing?.decision === 'dismissed' && Date.now() - existing.at < SNOOZE_MS) return

    let alive = true
    const timer = window.setTimeout(async () => {
      try {
        const [data, perm, sub] = await Promise.all([
          apiGet<{ reminders: { kind: string; enabled: boolean }[] }>('/reminders'),
          Promise.resolve(notificationPermission()),
          notificationPermission() === 'granted' && pushSupported()
            ? currentPushSubscription().catch(() => null)
            : Promise.resolve(null),
        ])
        if (!alive) return
        const hasReading = data.reminders.some((r) => r.kind === 'reading' && r.enabled)
        const hasHifz = data.reminders.some((r) => r.kind === 'memorization' && r.enabled)
        const deviceReady = perm === 'granted' && (!pushSupported() || !!sub)
        if (hasReading && hasHifz && deviceReady) {
          writeDecision(user.id, { decision: 'enabled', at: Date.now() })
          return
        }
        setStage('ask')
      } catch {
        // Offline or transient: still offer the reminder prompt.
        if (alive) setStage('ask')
      }
    }, 900)
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [ready, user])

  function dismiss() {
    if (user) writeDecision(user.id, { decision: 'dismissed', at: Date.now() })
    setStage('closed')
  }

  async function allow() {
    if (!user || stage === 'busy') return
    setStage('busy')
    const tz = deviceTimezone()
    let status: PushStatus = 'in-app'
    try {
      // Ask the browser first, while the click gesture is still active.
      let permission = notificationPermission()
      if (permission === 'default') permission = await requestNotificationPermission()
      if (permission === 'granted') {
        if (pushSupported()) {
          try {
            const parts = await subscribeToPush({ requestPermission: false })
            if (parts) {
              await apiPost('/push/subscribe', { ...parts, timezone: tz })
              status = 'on'
            }
          } catch (e) {
            console.warn('[qareen-reminders] device push subscription failed', e)
            status = 'in-app'
          }
        } else {
          status = 'unsupported'
        }
      } else if (permission === 'denied') {
        status = 'denied'
      }
      await apiPost<{ reminders: unknown[] }>('/reminders/defaults', { timezone: tz })
      writeDecision(user.id, { decision: 'enabled', at: Date.now() })
      setPushStatus(status)
      setStage('done')
      toast.success(`Daily reading (${formatReminderTimeLabel(defaultReminderTime('reading'))}) & Hifz (${formatReminderTimeLabel(defaultReminderTime('memorization'))}) reminders are on`, { duration: 6000 })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not enable reminders — please try again')
      setStage('ask')
    }
  }

  function onOpenChange(open: boolean) {
    if (open) return
    if (stage === 'busy') return
    if (stage === 'done') {
      setStage('closed')
      return
    }
    dismiss()
  }

  const tz = typeof window !== 'undefined' ? deviceTimezone() : 'UTC'
  const readingTime = formatReminderTimeLabel(defaultReminderTime('reading'))
  const hifzTime = formatReminderTimeLabel(defaultReminderTime('memorization'))
  const doneCopy =
    pushStatus === 'on'
      ? `You'll receive gentle reminders every day at ${readingTime} to read the Qur'an and ${hifzTime} to practise Hifz (${tz}) — even when Qareen is closed.`
      : pushStatus === 'denied'
        ? `Your daily reminders are set for ${readingTime} (reading) and ${hifzTime} (Hifz) in ${tz}. Notifications are blocked in this browser, so reminders will appear inside Qareen while it is open. Allow notifications in site settings to get them outside the app.`
        : pushStatus === 'unsupported'
          ? `Your daily reminders are set for ${readingTime} (reading) and ${hifzTime} (Hifz) in ${tz}. This browser cannot show background notifications yet, so reminders appear inside Qareen while it is open. On iPhone/iPad, add Qareen to your Home Screen for device notifications.`
          : `Your daily reminders are set for ${readingTime} (reading) and ${hifzTime} (Hifz) in ${tz}. Notifications were not enabled on this device, so reminders will appear inside Qareen while it is open.`

  const canPrompt = !!user && user.role !== 'GUEST'
  return (
    <Dialog open={canPrompt && stage !== 'closed'} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        {stage === 'done' ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-base">🔔 Reminders are on</DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">{doneCopy}</DialogDescription>
            </DialogHeader>
            <div className="rounded-xl border bg-muted/30 p-3 text-xs space-y-1.5">
              <div>📖 <span className="font-medium">Daily reading</span> · {readingTime} · every day</div>
              <div>🧠 <span className="font-medium">Hifz practice</span> · {hifzTime} · every day</div>
              <div className="text-muted-foreground">Quiet hours 10:00 PM – 6:00 AM. Change or turn off anytime.</div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setStage('closed')}>Done</Button>
              <Button onClick={() => { setStage('closed'); navigate('/notifications') }}>View reminders</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-base">🔔 Turn on daily Qur&apos;an reminders?</DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                Let Qareen gently remind you every day at <span className="font-medium text-foreground">{readingTime}</span> to read the Qur&apos;an and at <span className="font-medium text-foreground">{hifzTime}</span> to practise Hifz.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-xl border bg-muted/30 p-3 text-xs space-y-1.5">
              <div>📖 Daily reading reminder · {readingTime}</div>
              <div>🧠 Hifz / memorization reminder · {hifzTime}</div>
              <div className="text-muted-foreground">Time zone: {tz} · Quiet hours 10:00 PM – 6:00 AM</div>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              When your browser asks, choose <span className="font-medium text-foreground">Allow</span> so reminders can reach you even when Qareen is closed. You can change the time, days or turn them off anytime in Reminders.
            </p>
            <DialogFooter>
              <Button variant="ghost" disabled={stage === 'busy'} onClick={dismiss}>Not now</Button>
              <Button disabled={stage === 'busy'} onClick={() => void allow()}>
                {stage === 'busy' ? 'Enabling…' : 'Yes, enable reminders'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
