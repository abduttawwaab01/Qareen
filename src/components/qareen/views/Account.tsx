'use client'

// Recitation studio, reminders, settings, offline downloads, privacy & account.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from '../router'
import { apiDelete, apiGet, apiPost, useApiData } from '../api'
import { useSession, usePlayer } from '../store'
import { Spinner, EmptyState, Arabic } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { ADMIN_PHONE_DISPLAY, adminWhatsAppUrl } from '@/lib/contact'
import { defaultReminderTime } from '@/lib/reminder-defaults'
import { setPendingRecitation } from '../pendingShare'
import { ReciteCheck } from '../ReciteCheck'
import { DonationCard } from '../DonationNudge'
import { getStoredTheme, setThemeChoice } from '@/lib/theme'
import { quranDisplayAyahText } from '@/lib/arabic'
import {
  currentPushSubscription,
  deviceTimezone,
  notificationPermission,
  pushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/lib/push-client'
import { inQuietWindow, parseDays, parseHHMM } from '@/lib/reminder-schedule'

// ─────────── Recitation studio (local recording, honest about limits) ───────────

type SurahData = { surah: { id: number; nameEnglish: string; ayahCount: number }; ayat: { number: number; uthmani: string; translation: string | null }[] }

export function Recite() {
  const { user } = useSession()
  const player = usePlayer()
  const { navigate } = useRouter()
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; ayahCount: number }[] }>('/quran/surahs')
  const [surahId, setSurahId] = useState('112')
  const [ayah, setAyah] = useState('1')
  const [data, setData] = useState<SurahData | null>(null)
  const [consent, setConsent] = useState(false)
  const [checkActive, setCheckActive] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recordings, setRecordings] = useState<{ url: string; at: string; blob: Blob }[]>([])
  const mediaRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])

  useEffect(() => {
    apiGet<SurahData>(`/quran/surah/${surahId}`).then((d) => { setData(d); setAyah('1') }).catch(() => setData(null))
  }, [surahId])

  const current = data?.ayat.find((a) => a.number === Number(ayah))

  async function startRecording() {
    if (!consent) { setConsentPrompt(true); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      chunksRef.current = []
      const mr = new MediaRecorder(stream)
      mr.ondataavailable = (e) => chunksRef.current.push(e.data)
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        setRecordings((r) => [{ url: URL.createObjectURL(blob), at: new Date().toLocaleTimeString(), blob }, ...r])
        stream.getTracks().forEach((t) => t.stop())
      }
      mediaRef.current = mr
      mr.start()
      setRecording(true)
    } catch {
      toast.error('Microphone permission is required to record')
    }
  }
  function stopRecording() {
    mediaRef.current?.stop()
    setRecording(false)
  }
  const [consentPrompt, setConsentPrompt] = useState(false)

  if (!user) return <EmptyState icon="🎙" title="Sign in to use the recitation studio" hint="Recordings never leave your device in this build." />

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Recitation studio</h1>
      <div className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-xs text-gold-foreground">
        Record your voice, compare yourself with the reciter, and confirm your recitation word-by-word (live speech check in Chrome/Edge, guided self-check elsewhere). Tajweed <em>beauty</em> is refined with a qualified teacher — this studio is your honest practice mirror. Takes stay on this device unless <em>you</em> choose “Share to community” for one of them.
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <Label>Surah</Label>
          <Select value={surahId} onValueChange={(v) => { setSurahId(v); setAyah('1') }}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-56">{surahs?.surahs.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label>Ayah (1–{data?.surah.ayahCount ?? '…'})</Label>
          <Input inputMode="numeric" value={ayah} onChange={(e) => setAyah(e.target.value)} className="mt-1.5" />
        </div>
      </div>

      {current && (
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-4">
            <div className="text-center space-y-3">
              <Badge variant="outline">{data?.surah.nameEnglish} {surahId}:{ayah}</Badge>
              {!checkActive && (
                <>
                  <div><Arabic text={quranDisplayAyahText(current.uthmani, Number(surahId), Number(ayah))} size={32} /></div>
                  {current.translation && <p className="text-xs text-muted-foreground">{current.translation}</p>}
                </>
              )}
            </div>
            <ReciteCheck
              words={quranDisplayAyahText(current.uthmani, Number(surahId), Number(ayah)).split(/\s+/).filter(Boolean)}
              ayat={[{ number: Number(ayah), uthmani: current.uthmani }]}
              label={`${surahId}:${ayah}`}
              surahId={Number(surahId)}
              ayahNumber={Number(ayah)}
              onPlayReference={() => current && player.playTracks([{ surahId: Number(surahId), ayahNumber: Number(ayah), label: `Reference ${surahId}:${ayah}` }], 0)}
              onActiveChange={setCheckActive}
            />
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={() => current && player.playTracks([{ surahId: Number(surahId), ayahNumber: Number(ayah), label: `Reference ${surahId}:${ayah}` }], 0)}>▶ Reference</Button>
        {recording ? (
          <Button className="flex-1 bg-destructive hover:bg-destructive/90" onClick={stopRecording}>■ Stop recording</Button>
        ) : (
          <Button className="flex-1" onClick={startRecording}>● Longer free take</Button>
        )}
      </div>
      {recordings.length > 0 && (
        <Card className="rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              Your takes ({recordings.length})
              <details className="text-[11px] font-normal text-muted-foreground" dir="ltr">
                <summary className="cursor-pointer select-none list-none" aria-label="Details" title="Details">ⓘ</summary>
                <p className="mt-1">Any take can be replayed, kept privately, or shared with the community.</p>
              </details>
            </div>
            {recordings.map((r, i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex items-center gap-3">
                  <audio controls src={r.url} className="h-8 flex-1" />
                  <span className="text-[10px] text-muted-foreground">{r.at}</span>
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPendingRecitation({ blob: r.blob, kind: 'audio', mimeType: r.blob.type || 'audio/webm' })
                      navigate('/community')
                      toast.success('Take attached — add a caption in the community composer')
                    }}
                  >
                    Share to community
                  </Button>
                </div>
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setRecordings([])}>Clear takes</Button>
          </CardContent>
        </Card>
      )}

      <Dialog open={consentPrompt} onOpenChange={setConsentPrompt}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle className="text-base">Microphone consent</DialogTitle></DialogHeader>
          <DialogDescription className="text-xs">
            Qareen requests microphone access only while you record. Takes are stored in this browser tab, never uploaded, and disappear when you clear them or close the page. You can revoke access anytime in your browser settings.
          </DialogDescription>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConsentPrompt(false)}>Not now</Button>
            <Button onClick={() => { setConsent(true); setConsentPrompt(false); toast.success('Consent recorded for this session') }}>I understand</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─────────── Notifications & reminders ───────────

type Reminder = {
  id: string
  kind: string
  timeOfDay: string
  days: string
  enabled: boolean
  quietStart: string
  quietEnd: string
  timezone?: string
  lastSentAt?: string | null
}
const KINDS = [
  { key: 'reading', label: 'Daily reading' },
  { key: 'memorization', label: 'Memorization practice' },
  { key: 'revision', label: 'Scheduled revision' },
  { key: 'tajweed', label: 'Tajweed lesson' },
  { key: 'session-incomplete', label: 'Unfinished session' },
]
const DAY_OPTIONS = [
  { value: 1, short: 'Mo', long: 'Monday' },
  { value: 2, short: 'Tu', long: 'Tuesday' },
  { value: 3, short: 'We', long: 'Wednesday' },
  { value: 4, short: 'Th', long: 'Thursday' },
  { value: 5, short: 'Fr', long: 'Friday' },
  { value: 6, short: 'Sa', long: 'Saturday' },
  { value: 0, short: 'Su', long: 'Sunday' },
]
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0]

type ReminderDraft = { timeOfDay: string; days: number[]; enabled: boolean; quietStart: string; quietEnd: string }

function draftFromRow(kind: string, row?: Reminder): ReminderDraft {
  return {
    timeOfDay: row?.timeOfDay ?? defaultReminderTime(kind),
    days: row ? parseDays(row.days) : ALL_DAYS,
    enabled: row?.enabled ?? false,
    quietStart: row?.quietStart ?? '22:00',
    quietEnd: row?.quietEnd ?? '06:00',
  }
}

function daysSummary(days: number[]): string {
  if (days.length === 0) return 'No days selected — this reminder will not ring'
  if (days.length === 7) return 'Every day'
  if (days.length === 5 && !days.includes(0) && !days.includes(6) && days.includes(1) && days.includes(5)) return 'Weekdays (Mon–Fri)'
  return DAY_OPTIONS.filter((d) => days.includes(d.value)).map((d) => d.long.slice(0, 3)).join(', ')
}

function ReminderCard({
  kind,
  label,
  row,
  timezone,
  onSaved,
}: {
  kind: string
  label: string
  row?: Reminder
  timezone: string
  onSaved: (r: Reminder) => void
}) {
  const [draft, setDraft] = useState<ReminderDraft>(() => draftFromRow(kind, row))
  const draftRef = useRef(draft)
  draftRef.current = draft
  const seq = useRef(0)

  useEffect(() => {
    setDraft(draftFromRow(kind, row))
  }, [kind, row])

  async function commit(patch: Partial<ReminderDraft>, message?: string) {
    const next = { ...draftRef.current, ...patch }
    draftRef.current = next
    setDraft(next)
    const mySeq = ++seq.current
    try {
      const res = await apiPost<{ reminder: Reminder }>('/reminders', { kind, ...next, timezone })
      if (mySeq === seq.current) {
        onSaved(res.reminder)
        if (message) toast.success(message)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save reminder')
      if (mySeq === seq.current) setDraft(draftFromRow(kind, row))
    }
  }

  function toggleDay(value: number) {
    const has = draftRef.current.days.includes(value)
    const days = has
      ? draftRef.current.days.filter((d) => d !== value)
      : Array.from(new Set([...draftRef.current.days, value])).sort((a, b) => a - b)
    void commit({ days })
  }

  const deferred = inQuietWindow(
    parseHHMM(draft.timeOfDay, 8 * 60),
    parseHHMM(draft.quietStart, 22 * 60),
    parseHHMM(draft.quietEnd, 6 * 60),
  )

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-medium">{label}</div>
            <div className="text-[11px] text-muted-foreground">{daysSummary(draft.days)} · quiet {draft.quietStart}–{draft.quietEnd}</div>
          </div>
          <Switch
            checked={draft.enabled}
            onCheckedChange={(v) => void commit({ enabled: v }, v ? `${label} reminder on — gentle nudge only` : 'Reminder off')}
            aria-label={`Toggle ${label}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-muted-foreground">Time</span>
          <Input
            type="time"
            value={draft.timeOfDay}
            onChange={(e) => { if (e.target.value) void commit({ timeOfDay: e.target.value }) }}
            className="w-28 h-8 text-xs"
            aria-label={`${label} time`}
          />
          <div className="flex items-center gap-1" role="group" aria-label={`${label} days`}>
            {DAY_OPTIONS.map((d) => {
              const on = draft.days.includes(d.value)
              return (
                <button
                  type="button"
                  key={d.value}
                  onClick={() => toggleDay(d.value)}
                  aria-pressed={on}
                  aria-label={`${label} on ${d.long}`}
                  title={d.long}
                  className={cn(
                    'h-7 w-8 rounded-full border text-[11px] font-medium transition-colors',
                    on ? 'bg-primary text-primary-foreground border-primary' : 'text-muted-foreground hover:bg-muted border-input',
                  )}
                >
                  {d.short}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-muted-foreground">Quiet hours</span>
          <Input
            type="time"
            value={draft.quietStart}
            onChange={(e) => { if (e.target.value) void commit({ quietStart: e.target.value }) }}
            className="w-24 h-7 text-xs"
            aria-label={`${label} quiet hours start`}
          />
          <span className="text-xs text-muted-foreground">–</span>
          <Input
            type="time"
            value={draft.quietEnd}
            onChange={(e) => { if (e.target.value) void commit({ quietEnd: e.target.value }) }}
            className="w-24 h-7 text-xs"
            aria-label={`${label} quiet hours end`}
          />
          {deferred && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400">
              Set time falls in quiet hours — rings at {draft.quietEnd} instead
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export function Notifications() {
  const { user } = useSession()
  const { data, loading, refetch, setData } = useApiData<{ reminders: Reminder[] }>(user ? '/reminders' : null)
  const [pushCfg, setPushCfg] = useState<{ ready: boolean; publicKey: string | null } | null>(null)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('unsupported')
  const [subscribed, setSubscribed] = useState(false)
  const [endpoint, setEndpoint] = useState<string | null>(null)
  const [busy, setBusy] = useState<'enable' | 'disable' | 'test' | null>(null)
  const timezone = typeof window !== 'undefined' ? deviceTimezone() : 'UTC'
  const supported = typeof window !== 'undefined' && pushSupported()

  const refreshDevice = useCallback(async () => {
    setPermission(notificationPermission())
    const cfg = await apiGet<{ ready: boolean; publicKey: string | null }>('/push/config').catch(() => null)
    setPushCfg(cfg)
    const sub = await currentPushSubscription().catch(() => null)
    setSubscribed(!!sub)
    setEndpoint(sub?.endpoint ?? null)
  }, [])

  useEffect(() => {
    if (!user) return
    void refreshDevice()
  }, [user, refreshDevice])

  async function enableDevice() {
    setBusy('enable')
    try {
      if (!pushSupported()) {
        toast.error('This browser cannot show device notifications here. On iPhone/iPad, add Qareen to your Home Screen first.')
        return
      }
      if (!pushCfg?.ready) {
        const perm = await Notification.requestPermission()
        setPermission(perm)
        if (perm === 'granted') toast.success('Notifications allowed while Qareen is open. Device push is not configured on the server yet.')
        else toast.error('Notification permission was not granted')
        return
      }
      const parts = await subscribeToPush()
      if (!parts) {
        setPermission(notificationPermission())
        toast.error('Notification permission was not granted')
        return
      }
      await apiPost('/push/subscribe', { ...parts, timezone: deviceTimezone() })
      await refreshDevice()
      await refetch()
      toast.success('Notifications enabled on this device')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not enable notifications')
    } finally {
      setBusy(null)
    }
  }

  async function disableDevice() {
    setBusy('disable')
    try {
      const removed = await unsubscribeFromPush()
      const ep = removed ?? endpoint
      if (ep) await apiDelete('/push/subscribe', { endpoint: ep })
      await refreshDevice()
      toast.success('Device notifications turned off')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not turn off notifications')
    } finally {
      setBusy(null)
    }
  }

  async function sendTest() {
    setBusy('test')
    try {
      const res = await apiPost<{ sent: number; failed: number }>('/push/test', {})
      toast.success(res.failed ? `Sent to ${res.sent} device(s); ${res.failed} failed` : 'Test notification sent — check your device')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not send a test notification')
    } finally {
      setBusy(null)
    }
  }

  if (!user) return <EmptyState icon="🔔" title="Sign in to configure reminders" />
  if (loading || !data) return <Spinner />
  const byKind = new Map(data.reminders.map((r) => [r.kind, r]))

  function upsert(reminder: Reminder) {
    setData((prev) => {
      const list = prev?.reminders ?? []
      const exists = list.some((r) => r.kind === reminder.kind)
      return { reminders: exists ? list.map((r) => (r.kind === reminder.kind ? reminder : r)) : [...list, reminder] }
    })
  }

  let deviceStatus: string
  if (!supported) {
    deviceStatus = 'This browser cannot receive device notifications here. On iPhone/iPad, add Qareen to your Home Screen first (iOS 16.4+). Reminders still appear inside Qareen while it is open.'
  } else if (permission === 'denied') {
    deviceStatus = 'Notifications are blocked for this site. Allow them in your browser site settings, then try again.'
  } else if (subscribed && permission === 'granted') {
    deviceStatus = 'On — reminders ring on this device even when Qareen is closed.'
  } else if (permission === 'granted') {
    deviceStatus = pushCfg?.ready
      ? 'Allowed — finish enabling to receive reminders when Qareen is closed.'
      : 'Allowed for alerts while Qareen is open. Server push keys are not configured yet.'
  } else {
    deviceStatus = pushCfg?.ready
      ? 'Off — enable to receive reminders on this device, even when Qareen is closed.'
      : 'Off — server push keys are not configured yet, so reminders can only appear while Qareen is open in a tab.'
  }
  const showEnable = supported && !subscribed && permission !== 'denied' && (permission !== 'granted' || !!pushCfg?.ready)

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Reminders</h1>

      <Card className="rounded-2xl border-primary/30">
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Device notifications</div>
              <div className="text-[11px] text-muted-foreground">Your times use this device&apos;s time zone: {timezone}</div>
            </div>
            <Badge variant={subscribed && permission === 'granted' ? 'default' : 'outline'}>
              {subscribed && permission === 'granted' ? 'On' : permission === 'granted' ? 'In-app' : 'Off'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">{deviceStatus}</p>
          <div className="flex flex-wrap gap-2">
            {showEnable && (
              <Button size="sm" onClick={enableDevice} disabled={busy !== null}>
                {busy === 'enable' ? 'Enabling…' : permission === 'granted' ? 'Finish enabling' : 'Enable on this device'}
              </Button>
            )}
            {subscribed && (
              <>
                <Button size="sm" variant="outline" onClick={sendTest} disabled={busy !== null || !pushCfg?.ready}>
                  {busy === 'test' ? 'Sending…' : 'Send test notification'}
                </Button>
                <Button size="sm" variant="ghost" onClick={disableDevice} disabled={busy !== null}>
                  {busy === 'disable' ? 'Turning off…' : 'Turn off on this device'}
                </Button>
              </>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground">
            On iPhone/iPad, notifications require adding Qareen to your Home Screen (iOS 16.4+). On Android and desktop they arrive even when Qareen is closed.
          </p>
        </CardContent>
      </Card>

      {KINDS.map((k) => (
        <ReminderCard
          key={k.key}
          kind={k.key}
          label={k.label}
          row={byKind.get(k.key)}
          timezone={timezone}
          onSaved={upsert}
        />
      ))}
      <p className="text-[10px] text-muted-foreground">Qareen reminders never shame or guilt. Missed a day? The app simply welcomes you back.</p>
    </div>
  )
}

// ─────────── Settings ───────────

export function Settings() {
  const { user, prefs, savePrefs, reciters, logout, refreshPrefs } = useSession()
  const { navigate } = useRouter()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; ayahCount: number }[] }>('/quran/surahs')
  const current = useApiData<{ surahId: number | null; source: string }>('/hifz/current')

  if (!user) return <EmptyState icon="⚙" title="Sign in to manage settings" />

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Profile &amp; settings</h1>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2">
        <div className="text-sm font-medium">Account</div>
        <div className="text-xs text-muted-foreground">{user.email} · {user.role.replace('_', ' ')} {user.emailVerified ? '· verified' : '· email not verified'}</div>
        <Button size="sm" variant="outline" onClick={() => navigate('/privacy')}>Privacy &amp; data controls</Button>
        <Button size="sm" variant="outline" onClick={() => navigate('/feedback')}>✉ Send feedback to the admin</Button>
        <Button size="sm" variant="outline" onClick={() => navigate('/certificate')}>🏅 Hifz certificates & rewards</Button>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2">
        <div className="text-sm font-medium">💚 Support Qareen</div>
        <p className="text-xs text-muted-foreground">Qareen stays free for every learner. Bank details for saving and proof, or WhatsApp the support/super admin team for other account options.</p>
        <DonationCard compact />
      </CardContent></Card>

      <Card className="rounded-2xl qareen-surface"><CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-medium">How to use Qareen</div>
            <p className="text-xs text-muted-foreground mt-0.5">A quick guide for reading, listening, memorizing, and learning.</p>
          </div>
          <Badge variant="outline" className="text-[10px]">Guide</Badge>
        </div>

        <details className="group rounded-xl border bg-muted/20 px-3 py-2.5">
          <summary className="cursor-pointer list-none text-sm font-medium flex items-center justify-between gap-2">
            <span>Read &amp; listen to the Qur&apos;an</span>
            <span className="text-muted-foreground text-xs group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="mt-2 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
            <p>Open <span className="font-medium text-foreground">Qur&apos;an</span> from the menu to browse surahs/juz and open a surah.</p>
            <p>In the reader, tap an ayah to focus it. Open “Meaning” to tap any word for its verified meaning, transliteration, real word voice and tajweed rules.</p>
            <p>Use the player controls to play recitation, choose a reciter, and switch continuous/ayah mode.</p>
            <p>Use <span className="font-medium text-foreground">Audio</span> to explore reciters and set your default reciter.</p>
            <p>Use <span className="font-medium text-foreground">Search</span> to find ayat by text/reference.</p>
          </div>
        </details>

        <details className="group rounded-xl border bg-muted/20 px-3 py-2.5">
          <summary className="cursor-pointer list-none text-sm font-medium flex items-center justify-between gap-2">
            <span>Bookmarks, notes &amp; progress</span>
            <span className="text-muted-foreground text-xs group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="mt-2 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
            <p>While reading, save a bookmark or add a note to return to an ayah later.</p>
            <p>Open <span className="font-medium text-foreground">Bookmarks</span> or <span className="font-medium text-foreground">Notes</span> from the menu to review what you saved.</p>
            <p>Your reading and learning activity appears in <span className="font-medium text-foreground">Progress</span>. Daily goals can be adjusted below.</p>
          </div>
        </details>

        <details className="group rounded-xl border bg-muted/20 px-3 py-2.5">
          <summary className="cursor-pointer list-none text-sm font-medium flex items-center justify-between gap-2">
            <span>Memorization (Hifz)</span>
            <span className="text-muted-foreground text-xs group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="mt-2 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
            <p>Go to <span className="font-medium text-foreground">Hifz</span> to create/select a plan and start a session.</p>
            <p>During a focus session, stay in the session until you finish the required steps. This helps you complete memorization without distractions.</p>
            <p>If you get stuck in an active focus session, contact support/admin to reset the active session.</p>
            <p>Use <span className="font-medium text-foreground">Review</span> to practice due passages and strengthen retention.</p>
          </div>
        </details>

        <details className="group rounded-xl border bg-muted/20 px-3 py-2.5">
          <summary className="cursor-pointer list-none text-sm font-medium flex items-center justify-between gap-2">
            <span>Quiz &amp; Tajweed</span>
            <span className="text-muted-foreground text-xs group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="mt-2 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
            <p>Set your quiz passage, difficulty and length under Quiz defaults above. The Quiz page starts with those saved rules; “Follow my memorization” follows the surah in your active Hifz plan.</p>
            <p>Open <span className="font-medium text-foreground">Tajweed Academy</span> to study lessons and practice rules with examples.</p>
            <p>For recitation practice, use <span className="font-medium text-foreground">Recite studio</span> to record and compare your recitation. Tajweed quality is best confirmed with a qualified teacher.</p>
          </div>
        </details>

        <details className="group rounded-xl border bg-muted/20 px-3 py-2.5">
          <summary className="cursor-pointer list-none text-sm font-medium flex items-center justify-between gap-2">
            <span>Community, live classes &amp; sharing</span>
            <span className="text-muted-foreground text-xs group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="mt-2 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
            <p><span className="font-medium text-foreground">Community</span>: read posts as a guest. Sign in to like, comment, or post.</p>
            <p>Posts can include text reflections and supported media/links. Respectful conduct is required; harmful or inappropriate content may be removed.</p>
            <p><span className="font-medium text-foreground">Live classes</span>: browse scheduled classes and join the meeting link/room when available.</p>
            <p>Approved teachers/admins can create live classes. Teacher accounts require admin approval.</p>
          </div>
        </details>

        <details className="group rounded-xl border bg-muted/20 px-3 py-2.5">
          <summary className="cursor-pointer list-none text-sm font-medium flex items-center justify-between gap-2">
            <span>Account, settings &amp; privacy</span>
            <span className="text-muted-foreground text-xs group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="mt-2 text-xs text-muted-foreground space-y-1.5 leading-relaxed">
            <p>Use this page to change appearance, Arabic font/size, audio defaults, goals, and reminders.</p>
            <p><span className="font-medium text-foreground">Offline/Downloads</span> lets you save content for use with limited connectivity (where available).</p>
            <p><span className="font-medium text-foreground">Privacy &amp; data controls</span> lets you manage your account data options.</p>
            <p>Need help or a special allowance (longer posts/uploads)? Use the request form below or the Feedback page.</p>
          </div>
        </details>
      </CardContent></Card>

      <QuotaRequestCard />

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-4">
        <div className="text-sm font-medium">Appearance</div>
        <div className="flex items-center justify-between">
          <Label className="text-xs">Theme</Label>
          <Select value={getStoredTheme() ?? prefs.theme} onValueChange={(v) => { setThemeChoice(v as 'light' | 'dark' | 'system'); void savePrefs({ theme: v as 'light' | 'dark' | 'system' }).catch(() => {}) }}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="light">Light (ivory)</SelectItem>
              <SelectItem value="dark">Dark (charcoal green)</SelectItem>
              <SelectItem value="system">Follow system</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Arabic font</Label>
          <Select value={prefs.arabicFont} onValueChange={(v) => void savePrefs({ arabicFont: v as 'scheherazade' | 'amiri' | 'amiri-quran' })}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="scheherazade">Scheherazade New</SelectItem>
              <SelectItem value="amiri">Amiri</SelectItem>
              <SelectItem value="amiri-quran">Amiri Quran</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Arabic size · {prefs.arabicFontSize}px</Label>
          <Slider className="mt-2" value={[prefs.arabicFontSize]} min={22} max={56} step={2} onValueChange={(v) => void savePrefs({ arabicFontSize: v[0] })} />
        </div>
        <div className="flex items-center justify-between">
          <Label className="text-xs">Transliteration under Arabic</Label>
          <Switch checked={prefs.showTransliteration} onCheckedChange={(v) => void savePrefs({ showTransliteration: v })} />
        </div>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-4">
        <div className="text-sm font-medium">Audio</div>
        <div>
          <Label className="text-xs">Default reciter</Label>
          <Select value={prefs.defaultReciter} onValueChange={(v) => { const r = reciters.find((x) => x.id === v); void savePrefs({ defaultReciter: v }).catch(() => {}); if (r) usePlayer.getState().setReciter(r.id, r.name) }}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-56">{reciters.map((r) => <SelectItem key={r.id} value={r.id}>{r.name} · {r.style}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Recitation mode</Label>
          <Select value={prefs.recitationMode} onValueChange={(v) => void savePrefs({ recitationMode: v as 'continuous' | 'ayah' })}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="continuous">Continuous</SelectItem>
              <SelectItem value="ayah">Ayah by ayah</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-4">
        <div>
          <div className="text-sm font-medium">Quiz defaults</div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Quizzes open with these rules. “Follow my memorization” uses the surah of your active Hifz passage.
          </p>
          {current.data?.surahId && (
            <p className="text-[11px] text-primary mt-1">
              Currently following Surah {current.data.surahId} ({current.data.source.replace('_', ' ')})
            </p>
          )}
        </div>
        <div>
          <Label className="text-xs">Passage scope</Label>
          <Select value={prefs.quizScope} onValueChange={(v) => void savePrefs({ quizScope: v as typeof prefs.quizScope })}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Follow my memorization</SelectItem>
              <SelectItem value="all">Whole Qur&apos;an</SelectItem>
              <SelectItem value="surah">One surah</SelectItem>
              <SelectItem value="juz">One juz</SelectItem>
              <SelectItem value="custom">Surah range</SelectItem>
              <SelectItem value="review">My Hifz passages</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {prefs.quizScope === 'surah' && (
          <div>
            <Label className="text-xs">Surah</Label>
            <Select value={String(prefs.quizSurah)} onValueChange={(v) => void savePrefs({ quizSurah: Number(v) })}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-56">
                {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        {prefs.quizScope === 'juz' && (
          <div>
            <Label className="text-xs">Juz</Label>
            <Select value={String(prefs.quizJuz)} onValueChange={(v) => void savePrefs({ quizJuz: Number(v) })}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Array.from({ length: 30 }, (_, i) => <SelectItem key={i + 1} value={String(i + 1)}>Juz {i + 1}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        {prefs.quizScope === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">From surah</Label>
              <Select value={String(prefs.quizFromSurah)} onValueChange={(v) => {
                const from = Number(v)
                void savePrefs({ quizFromSurah: from, quizToSurah: Math.max(from, prefs.quizToSurah) })
              }}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-56">
                  {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">To surah</Label>
              <Select value={String(prefs.quizToSurah)} onValueChange={(v) => {
                const to = Number(v)
                void savePrefs({ quizToSurah: to, quizFromSurah: Math.min(to, prefs.quizFromSurah) })
              }}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-56">
                  {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <div>
          <Label className="text-xs">Difficulty</Label>
          <Select value={prefs.quizDifficulty} onValueChange={(v) => void savePrefs({ quizDifficulty: v as 'beginner' | 'intermediate' | 'advanced' })}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="beginner">Beginner</SelectItem>
              <SelectItem value="intermediate">Intermediate</SelectItem>
              <SelectItem value="advanced">Advanced</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Questions · {prefs.quizLength}</Label>
          <Slider className="mt-2" value={[prefs.quizLength]} min={3} max={20} step={1} onValueChange={(v) => void savePrefs({ quizLength: v[0] })} />
        </div>
        <div className="flex items-center justify-between">
          <Label className="text-xs">Word meanings in reader</Label>
          <Switch checked={prefs.wordByWordEnabled} onCheckedChange={(v) => void savePrefs({ wordByWordEnabled: v })} />
        </div>
        <div className="flex items-center justify-between">
          <Label className="text-xs">Play Bismillah when the app opens (Husary)</Label>
          <Switch checked={prefs.bismillahOnLoad} onCheckedChange={(v) => void savePrefs({ bismillahOnLoad: v })} />
        </div>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-4">
        <div className="text-sm font-medium">Daily goals</div>
        {([
          ['dailyMinutesGoal', 'Learning minutes', 5, 120, 5],
          ['dailyAyatReadGoal', 'Ayat to read', 1, 100, 1],
          ['dailyAyatMemorizeGoal', 'Ayat to memorize', 1, 20, 1],
        ] as const).map(([key, label, min, max, step]) => (
          <div key={key}>
            <Label className="text-xs">{label} · {prefs[key]}</Label>
            <Slider className="mt-2" value={[prefs[key]]} min={min} max={max} step={step} onValueChange={(v) => { void savePrefs({ [key]: v[0] } as any).catch(() => {}) }} />
          </div>
        ))}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm">Analytics &amp; streaks</div>
            <div className="text-xs text-muted-foreground">Turn off to hide rings and streak counts</div>
          </div>
          <Switch checked={prefs.gamificationEnabled} onCheckedChange={(v) => void savePrefs({ gamificationEnabled: v })} />
        </div>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-3">
        <div className="text-sm font-medium">Session</div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={async () => { await logout().catch(() => {}); toast.success('Signed out — peace be with you'); navigate('/') }}>Sign out</Button>
          <Button variant="ghost" onClick={async () => { await refreshPrefs(); toast.success('Preferences re-synced') }}>Re-sync prefs</Button>
        </div>
      </CardContent></Card>
    </div>
  )
}

function QuotaRequestCard() {
  const [reason, setReason] = useState('')
  const [requestedMb, setRequestedMb] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    try {
      await apiPost('/quota-requests', { reason: reason.trim(), requestedMb: requestedMb ? Number(requestedMb) : undefined })
      toast.success('Request sent to the admin — they will review it')
      setReason(''); setRequestedMb('')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not send the request')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="rounded-2xl"><CardContent className="p-4 space-y-3">
      <div>
        <div className="text-sm font-medium">Need more time or upload space?</div>
        <div className="text-xs text-muted-foreground">Posts last up to 72 hours and uploads are capped. Ask the admin for a custom allowance — the app stays free either way.</div>
      </div>
      <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell the admin what you need and why" />
      <div className="flex items-center gap-2">
        <Input inputMode="numeric" value={requestedMb} onChange={(e) => setRequestedMb(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="Extra MB (optional)" className="w-40" />
        <Button size="sm" onClick={submit} disabled={busy || reason.trim().length < 10}>{busy ? 'Sending…' : 'Request allowance'}</Button>
      </div>
    </CardContent></Card>
  )
}

// ─────────── Downloads (offline packs) ───────────

type DownloadsData = { records: { kind: string; editionCode: string; sizeBytes: number; downloadedAt: string }[]; capabilities: Record<string, string> }
type PackMeta = { pack: string; attribution: string }

const PACKS = [
  { kind: 'quran-text', label: "Qur'an — Uthmani text", endpoint: '/downloads/pack?kind=quran-text', storageKey: 'qareen-pack-quran-uthmani', desc: 'All 6,236 ayat, verified Tanzil text' },
  { kind: 'translation', label: 'Translation — Saheeh International (EN)', endpoint: '/downloads/pack?kind=translation', storageKey: 'qareen-pack-en-sahih', desc: 'English interpretation, labeled with translator' },
  { kind: 'tajweed-lessons', label: 'Tajweed Academy lessons', endpoint: '/downloads/pack?kind=tajweed-lessons', storageKey: 'qareen-pack-tajweed', desc: 'All published lessons for offline study' },
]

export function Downloads() {
  const { user } = useSession()
  const { data, loading, refetch } = useApiData<DownloadsData>(user ? '/downloads' : null)
  const [busy, setBusy] = useState<string | null>(null)

  if (!user) return <EmptyState icon="⬇" title="Sign in to manage offline content" />
  if (loading || !data) return <Spinner />

  function localPack(key: string): { size: number } | null {
    try {
      const raw = localStorage.getItem(key)
      return raw ? { size: raw.length } : null
    } catch { return null }
  }

  async function download(kind: string, endpoint: string, storageKey: string) {
    setBusy(kind)
    try {
      const res = await apiGet<PackMeta & Record<string, unknown>>(endpoint)
      const raw = JSON.stringify(res)
      localStorage.setItem(storageKey, raw)
      await apiPost('/downloads', { kind, editionCode: storageKey.replace('qareen-pack-', kind === 'quran-text' ? 'quran-uthmani' : kind === 'translation' ? 'en-sahih' : 'tajweed-v1'), sizeBytes: raw.length })
      toast.success('Pack saved on this device')
      refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Download failed')
    } finally {
      setBusy(null)
    }
  }

  async function remove(kind: string, storageKey: string) {
    localStorage.removeItem(storageKey)
    await fetch('/api/downloads', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, editionCode: 'x' }) }).catch(() => {})
    refetch()
    toast.success('Pack removed from device')
  }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Offline downloads</h1>
      <p className="text-xs text-muted-foreground">Content stored on this device works without internet. Audio is streaming-only until per-reciter offline terms are confirmed.</p>
      {PACKS.map((p) => {
        const local = localPack(p.storageKey)
        return (
          <Card key={p.kind} className="rounded-2xl">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{p.label}</div>
                <div className="text-xs text-muted-foreground">{p.desc}{local ? ` · ${(local.size / 1024 / 1024).toFixed(1)} MB on device` : ''}</div>
              </div>
              {local ? (
                <Button size="sm" variant="outline" onClick={() => remove(p.kind, p.storageKey)}>Remove</Button>
              ) : (
                <Button size="sm" disabled={busy === p.kind} onClick={() => download(p.kind, p.endpoint, p.storageKey)}>{busy === p.kind ? 'Saving…' : 'Download'}</Button>
              )}
            </CardContent>
          </Card>
        )
      })}
      <Card className="rounded-2xl border-dashed">
        <CardContent className="p-4 text-xs text-muted-foreground">
          <strong>Audio offline:</strong> {data.capabilities.audio}. {data.capabilities.audioNote}
          <br /><strong>Sync policy:</strong> offline edits (notes, revisions) sync when you reconnect; if the same record changed on the server, the newer timestamp wins (last-write-wins per record).
        </CardContent>
      </Card>
    </div>
  )
}

// ─────────── Privacy & account management ───────────

export function Privacy() {
  const { user, logout } = useSession()
  const { navigate } = useRouter()
  const [pw, setPw] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (!user) return <EmptyState icon="🔒" title="Sign in to manage your data" />

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Privacy &amp; account</h1>
      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2 text-sm">
        <div className="font-medium">Your data, your control</div>
        <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4">
          <li>Notes, reflections, and recordings are private — never shared with teachers, parents, or admins.</li>
          <li>Progress shared via classroom features is limited to memorization &amp; activity summaries.</li>
          <li>Voice recordings in the recitation studio never leave your device.</li>
          <li>Analytics is opt-out anytime (Settings → Analytics).</li>
        </ul>
        <Button size="sm" variant="outline" onClick={async () => {
          const res = await fetch('/api/auth/export', { credentials: 'same-origin' })
          const blob = await res.blob()
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url; a.download = 'qareen-export.json'; a.click()
          URL.revokeObjectURL(url)
          toast.success('Export downloaded')
        }}>Export all my data (JSON)</Button>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2 text-sm">
        <div className="font-medium text-destructive">Delete account</div>
        <p className="text-xs text-muted-foreground">Irreversible. Removes bookmarks, notes, hifz plans, quiz history, and preferences. Qur&apos;anic content is shared and remains, of course.</p>
        <Button size="sm" variant="destructive" onClick={() => setConfirmOpen(true)}>Delete my account…</Button>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2 text-sm">
        <div className="font-medium">Contact the admin</div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          For requests an automated flow cannot cover — restoring a mistaken account, keeping a community update
          longer than 72 hours, reporting a concern, or anything else — write to the platform admin,{' '}
          on WhatsApp{' '}
          <a className="text-primary underline underline-offset-2" href={adminWhatsAppUrl('a data or account request')} target="_blank" rel="noreferrer">{ADMIN_PHONE_DISPLAY}</a>.
          As-salamu alaykum — replies are given with care.
        </p>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2 text-sm">
        <div className="font-medium">Policies</div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Qareen stores the minimum needed to run your learning: account email, hashed password (scrypt), preferences, and learning records.
          Passwords are never stored in plain text; sessions are HttpOnly signed cookies; role-based checks guard every API.
          Qur&apos;an text: Tanzil.net via AlQuran.cloud (attribution preserved). Audio: everyayah.com (attribution per reciter).
          Tafsir: Ibn Kathir EN via AlQuran.cloud, rate-limited and cached. No advertising is shown during learning experiences.
        </p>
      </CardContent></Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle className="text-base">Confirm deletion</DialogTitle></DialogHeader>
          <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Confirm your password" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={pw.length < 4} onClick={async () => {
              try {
                const res = await fetch('/api/auth/delete-account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) })
                const body = await res.json()
                if (!res.ok || body.ok === false) throw new Error(body.error ?? 'Failed')
                await logout()
                toast.success('Account deleted. Peace be with you.')
                navigate('/')
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Failed')
              }
            }}>Delete forever</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
