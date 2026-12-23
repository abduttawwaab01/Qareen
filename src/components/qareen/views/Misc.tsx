'use client'

// Bookmarks + Notes + Tafsir hub + Progress screens share helper patterns here.
import { useState } from 'react'
import { useRouter } from '../router'
import { apiPost, apiGet, useApiData } from '../api'
import { useSession, usePlayer } from '../store'
import { Arabic, Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

// ─────────── Bookmarks ───────────

type Bookmark = { id: string; surahId: number; ayahNumber: number; createdAt: string }

export function Bookmarks() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const { data, loading, refetch } = useApiData<{ bookmarks: Bookmark[] }>(user ? '/bookmarks' : null)
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; nameArabic: string }[] }>('/quran/surahs')

  if (!user) return <EmptyState icon="🔖" title="Sign in to keep bookmarks" hint="Your saved ayat sync across devices." />
  if (loading) return <Spinner />
  const name = (id: number) => surahs?.surahs.find((s) => s.id === id)?.nameEnglish ?? `Surah ${id}`

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32">
      <h1 className="text-xl font-semibold mb-4">Bookmarks</h1>
      {!data?.bookmarks.length ? (
        <EmptyState title="No bookmarks yet" hint="Tap ☆ on any ayah in the reader to save it here." />
      ) : (
        <div className="space-y-2">
          {data.bookmarks.map((b) => (
            <Card key={b.id} className="rounded-2xl hover:shadow-sm">
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <button className="text-left min-w-0" onClick={() => navigate(`/quran/${b.surahId}`, { ayah: b.ayahNumber })}>
                  <div className="font-medium text-sm">{name(b.surahId)} {b.surahId}:{b.ayahNumber}</div>
                  <div className="text-xs text-muted-foreground">Saved {new Date(b.createdAt).toLocaleDateString()}</div>
                </button>
                <div className="flex gap-1.5 shrink-0">
                  <Button size="sm" variant="ghost" onClick={async () => { const p = await apiGet<{ ayat: { number: number; uthmani: string }[] }>(`/quran/surah/${b.surahId}`); const a = p.ayat.find((x) => x.number === b.ayahNumber); if (a) { const { playTracks } = await import('../store').then((m) => ({ playTracks: m.usePlayer.getState().playTracks })); playTracks([{ surahId: b.surahId, ayahNumber: b.ayahNumber, label: `${name(b.surahId)} ${b.surahId}:${b.ayahNumber}` }], 0) } }}>▶</Button>
                  <Button size="sm" variant="ghost" onClick={async () => { await apiPost('/bookmarks', { surahId: b.surahId, ayahNumber: b.ayahNumber }); refetch() }}>Remove</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

// ─────────── Notes ───────────

type Note = { id: string; surahId: number; ayahNumber: number; body: string; updatedAt: string }

export function Notes() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const { data, loading, refetch } = useApiData<{ notes: Note[] }>(user ? '/notes' : null)
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string }[] }>('/quran/surahs')
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  if (!user) return <EmptyState icon="📝" title="Sign in to keep reflections" hint="Notes are private to your account — never shared with teachers or parents." />
  if (loading) return <Spinner />
  const name = (id: number) => surahs?.surahs.find((s) => s.id === id)?.nameEnglish ?? `Surah ${id}`

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32">
      <h1 className="text-xl font-semibold mb-1">Notes &amp; reflections</h1>
      <p className="text-xs text-muted-foreground mb-4">Private by design. Tafsir and translations live separately in the reader.</p>
      {!data?.notes.length ? (
        <EmptyState title="No notes yet" hint="Tap ✎ on an ayah in the reader to write a reflection." />
      ) : (
        <div className="space-y-3">
          {data.notes.map((n) => (
            <Card key={n.id} className="rounded-2xl">
              <CardContent className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <button className="text-sm font-medium text-primary" onClick={() => navigate(`/quran/${n.surahId}`, { ayah: n.ayahNumber })}>
                    {name(n.surahId)} {n.surahId}:{n.ayahNumber}
                  </button>
                  <span className="text-[10px] text-muted-foreground">{new Date(n.updatedAt).toLocaleDateString()}</span>
                </div>
                <Textarea
                  value={drafts[n.id] ?? n.body}
                  onChange={(e) => setDrafts({ ...drafts, [n.id]: e.target.value })}
                  rows={3}
                />
                <div className="flex gap-2 justify-end">
                  <Button size="sm" variant="outline" onClick={async () => { await apiPost('/notes', { surahId: n.surahId, ayahNumber: n.ayahNumber, body: drafts[n.id] ?? n.body }); toast.success('Note updated'); refetch() }}>Save</Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { await fetch('/api/notes', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: n.id }) }); refetch() }}>Delete</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

// ─────────── Tafsir hub ───────────

export function TafsirHub() {
  const { navigate } = useRouter()
  const [ref, setRef] = useState('2:255')
  const [result, setResult] = useState<{ text: string | null; note?: string; attribution?: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function fetchTafsir() {
    const m = ref.trim().match(/^(\d{1,3})\s*[:\-.]\s*(\d{1,3})$/)
    if (!m) { setError('Use a reference like 2:255'); setResult(null); return }
    setError(null)
    setLoading(true)
    try {
      const r = await apiGet<{ text: string | null; note?: string; attribution?: string }>(`/tafsir?surah=${m[1]}&ayah=${m[2]}`)
      setResult(r)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32">
      <h1 className="text-xl font-semibold mb-1">Understanding &amp; Tafsir</h1>
      <p className="text-xs text-muted-foreground mb-4">
        Tafsir Ibn Kathir (English, abridged) via AlQuran.cloud — always labeled as interpretation, separate from the Qur&apos;anic text.
      </p>
      <div className="flex gap-2 mb-4">
        <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Surah:ayah — e.g. 2:255" aria-label="Ayah reference" />
        <Button onClick={fetchTafsir} disabled={loading}>{loading ? 'Fetching…' : 'Open tafsir'}</Button>
        <Button variant="outline" onClick={() => navigate('/quran/2', { ayah: 255 })}>In reader</Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {result && (
        <Card className="rounded-2xl">
          <CardContent className="p-5">
            {result.text ? <p className="text-sm leading-relaxed whitespace-pre-line">{result.text}</p> : <p className="text-sm text-muted-foreground">{result.note}</p>}
            <p className="text-[10px] text-muted-foreground border-t mt-4 pt-3">{result.attribution}</p>
          </CardContent>
        </Card>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-6">
        {[
          { label: 'Tafsir of Ayat al-Kursi', ref: '2:255' },
          { label: 'Surah Al-Fatiha opening', ref: '1:1' },
          { label: 'Surah Al-Ikhlas', ref: '112:1' },
        ].map((q) => (
          <button key={q.ref} onClick={() => { setRef(q.ref); setTimeout(fetchTafsir, 50) }} className="rounded-xl border p-3 text-xs text-left hover:bg-muted/50">{q.label}</button>
        ))}
      </div>
    </div>
  )
}

// ─────────── Progress analytics ───────────

type Summary = {
  today: { ayahRead: number; minutesRead: number; ayahMemorized: number; revisionsDone: number } | null
  activity: { date: string; ayahRead: number; ayahMemorized: number; revisionsDone: number }[]
  streak: number
  statusDist: Record<string, number>
  passagesTotal: number
  coveredAyat: number
  needsRevision: number
  avgAccuracy: number
  tajweedCompleted: number
  gamificationEnabled: boolean
}

export function Progress() {
  const { user, savePrefs } = useSession()
  const { data, loading, refetch } = useApiData<Summary>(user ? '/progress/summary' : null)
  const [corrections, setCorrections] = useState<Record<string, number>>({})

  if (!user) return <EmptyState icon="📈" title="Sign in to see your growth" />
  if (loading || !data) return <Spinner />

  // 8-week grid
  const days: { date: string; active: boolean }[] = []
  const activeDates = new Set(data.activity.filter((a) => a.ayahRead + a.ayahMemorized + a.revisionsDone > 0).map((a) => a.date))
  for (let i = 55; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 3600 * 1000).toISOString().slice(0, 10)
    days.push({ date: d, active: activeDates.has(d) })
  }

  async function correct(date: string, field: string) {
    const value = corrections[`${date}:${field}`]
    if (value === undefined) return
    await fetch('/api/progress/summary', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, field, value }) })
    toast.success('Record corrected')
    refetch()
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto pb-32 space-y-5">
      <h1 className="text-xl font-semibold">Learning analytics</h1>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Stat label="🔥 Day streak" value={data.streak} note="gentle, not guilt" />
        <Stat label="Ayat in hifz" value={data.coveredAyat} />
        <Stat label="Quiz accuracy" value={`${Math.round(data.avgAccuracy)}%`} />
        <Stat label="Tajweed lessons" value={data.tajweedCompleted} />
      </div>

      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <div className="text-sm font-medium mb-3">Consistency — last 8 weeks</div>
          <div className="grid grid-cols-14 gap-1" style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}>
            {days.map((d) => (
              <div key={d.date} title={d.date} className={`h-5 rounded-[4px] ${d.active ? 'bg-primary' : 'bg-muted'}`} />
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground mt-2">A missed day is simply a rest day. Your rhythm returns the moment you return.</p>
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-2 gap-3">
        <Card className="rounded-2xl">
          <CardContent className="p-4 space-y-2">
            <div className="text-sm font-medium">Memorization statuses</div>
            {(['STABLE', 'DEVELOPING', 'LEARNING', 'NEW'] as const).map((k) => (
              <div key={k} className="flex items-center gap-2 text-sm">
                <span className="w-24 text-xs text-muted-foreground capitalize">{k.toLowerCase()}</span>
                <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${(data.statusDist[k] / Math.max(1, data.passagesTotal)) * 100}%` }} />
                </div>
                <span className="text-xs w-8 text-right">{data.statusDist[k] ?? 0}</span>
              </div>
            ))}
            {data.needsRevision > 0 && <p className="text-xs text-muted-foreground pt-1">{data.needsRevision} passage(s) flagged for extra attention — revisiting them slowly is exactly right.</p>}
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="text-sm font-medium">Understand what you track</div>
            <ul className="text-xs text-muted-foreground space-y-1.5 list-disc pl-4">
              <li><strong className="text-foreground">Read</strong> — ayah opened in the reader</li>
              <li><strong className="text-foreground">Studied</strong> — translation/tafsir engaged</li>
              <li><strong className="text-foreground">Memorized</strong> — passage in your hifz plan</li>
              <li><strong className="text-foreground">Recalled</strong> — successful revision</li>
            </ul>
            <div className="flex items-center justify-between pt-2 border-t">
              <div>
                <div className="text-sm font-medium">Quiet analytics</div>
                <div className="text-xs text-muted-foreground">Show streaks &amp; rings (no gamification)</div>
              </div>
              <input
                type="checkbox"
                checked={data.gamificationEnabled}
                onChange={(e) => { void savePrefs({ gamificationEnabled: e.target.checked }).catch(() => {}); refetch() }}
                className="h-4 w-4 accent-[var(--primary)]"
                aria-label="Enable gamification"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <div className="text-sm font-medium mb-1">Correct your records</div>
          <p className="text-xs text-muted-foreground mb-3">Your data belongs to you — adjust today&apos;s ledger if needed.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['ayahRead', 'ayahMemorized', 'revisionsDone', 'minutesRead'] as const).map((f) => (
              <div key={f} className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-wide text-muted-foreground">{f.replace(/([A-Z])/g, ' $1').toLowerCase()}</label>
                <div className="flex gap-1">
                  <Input inputMode="numeric" className="h-8 text-xs" placeholder={String(data.today?.[f] ?? 0)} value={corrections[`today:${f}`] ?? ''} onChange={(e) => setCorrections({ ...corrections, [`today:${f}`]: Number(e.target.value) })} />
                  <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => correct('today', f)}>Set</Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <div className="text-2xl font-semibold text-primary">{value}</div>
        <div className="text-xs text-muted-foreground">{label}{note ? ` · ${note}` : ''}</div>
      </CardContent>
    </Card>
  )
}
