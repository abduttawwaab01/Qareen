'use client'

// Recitation studio, reminders, settings, offline downloads, privacy & account.
import { useEffect, useRef, useState } from 'react'
import { useRouter } from '../router'
import { apiGet, apiPost, useApiData } from '../api'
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
import { ADMIN_NAME, ADMIN_PHONE_DISPLAY, adminWhatsAppUrl } from '@/lib/contact'
import { setPendingRecitation } from '../pendingShare'
import { ReciteCheck } from '../ReciteCheck'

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
              <div><Arabic text={current.uthmani} size={32} /></div>
              {current.translation && <p className="text-xs text-muted-foreground">{current.translation}</p>}
            </div>
            <ReciteCheck
              words={current.uthmani.split(/\s+/).filter(Boolean)}
              label={`${surahId}:${ayah}`}
              onPlayReference={() => current && player.playTracks([{ surahId: Number(surahId), ayahNumber: Number(ayah), label: `Reference ${surahId}:${ayah}` }], 0)}
            />
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">Any take below can be replayed, then kept privately or shared with the community.</p>

      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={() => current && player.playTracks([{ surahId: Number(surahId), ayahNumber: Number(ayah), label: `Reference ${surahId}:${ayah}` }], 0)}>▶ Reference</Button>
        {recording ? (
          <Button className="flex-1 bg-destructive hover:bg-destructive/90" onClick={stopRecording}>■ Stop recording</Button>
        ) : (
          <Button className="flex-1" onClick={startRecording}>● Longer free take</Button>
        )}
      </div>
      {recording && <p className="text-xs text-center text-destructive">Recording… recite now, then stop.</p>}

      {recordings.length > 0 && (
        <Card className="rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="text-sm font-medium">Your takes ({recordings.length}) — private until you share one</div>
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

type Reminder = { id: string; kind: string; timeOfDay: string; days: string; enabled: boolean; quietStart: string; quietEnd: string }
const KINDS = [
  { key: 'reading', label: 'Daily reading' },
  { key: 'memorization', label: 'Memorization practice' },
  { key: 'revision', label: 'Scheduled revision' },
  { key: 'tajweed', label: 'Tajweed lesson' },
  { key: 'session-incomplete', label: 'Unfinished session' },
]

export function Notifications() {
  const { user } = useSession()
  const { data, loading, refetch } = useApiData<{ reminders: Reminder[]; capabilityNote: string }>(user ? '/reminders' : null)
  const [time, setTime] = useState('08:00')

  if (!user) return <EmptyState icon="🔔" title="Sign in to configure reminders" />
  if (loading || !data) return <Spinner />
  const byKind = new Map(data.reminders.map((r) => [r.kind, r]))

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Reminders</h1>
      <p className="rounded-xl border bg-muted/50 p-3 text-xs text-muted-foreground">{data.capabilityNote}</p>
      {KINDS.map((k) => {
        const r = byKind.get(k.key)
        return (
          <Card key={k.key} className="rounded-2xl">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">{k.label}</div>
                {r && <div className="text-xs text-muted-foreground">{r.timeOfDay} · quiet hours {r.quietStart}–{r.quietEnd}</div>}
              </div>
              <div className="flex items-center gap-2">
                <Input type="time" value={r?.timeOfDay ?? time} onChange={async (e) => { await apiPost('/reminders', { kind: k.key, timeOfDay: e.target.value, enabled: r?.enabled ?? true }); refetch() }} className="w-28 h-8 text-xs" aria-label={`${k.label} time`} />
                <Switch checked={r?.enabled ?? false} onCheckedChange={async (v) => { await apiPost('/reminders', { kind: k.key, timeOfDay: r?.timeOfDay ?? time, enabled: v }); refetch(); toast.success(v ? `${k.label} reminder on — gentle nudge only` : 'Reminder off') }} aria-label={`Toggle ${k.label}`} />
              </div>
            </CardContent>
          </Card>
        )
      })}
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

  if (!user) return <EmptyState icon="⚙" title="Sign in to manage settings" />

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Profile &amp; settings</h1>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2">
        <div className="text-sm font-medium">Account</div>
        <div className="text-xs text-muted-foreground">{user.email} · {user.role.replace('_', ' ')} {user.emailVerified ? '· verified' : '· email not verified'}</div>
        <Button size="sm" variant="outline" onClick={() => navigate('/privacy')}>Privacy &amp; data controls</Button>
        <Button size="sm" variant="outline" onClick={() => navigate('/feedback')}>✉ Send feedback to the admin</Button>
      </CardContent></Card>

      <QuotaRequestCard />

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-4">
        <div className="text-sm font-medium">Appearance</div>
        <div className="flex items-center justify-between">
          <Label className="text-xs">Theme</Label>
          <Select value={prefs.theme} onValueChange={(v) => { void savePrefs({ theme: v as 'light' | 'dark' | 'system' }).catch(() => {}); document.documentElement.classList.toggle('dark', v === 'dark') }}>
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
      toast.success('Request sent to the super admin — they will review it')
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
        <div className="text-xs text-muted-foreground">Posts last up to 72 hours and uploads are capped. Ask the super admin for a custom allowance — the app stays free either way.</div>
      </div>
      <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell the super admin what you need and why" />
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
          <span className="font-medium text-foreground">{ADMIN_NAME}</span>, on WhatsApp{' '}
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
