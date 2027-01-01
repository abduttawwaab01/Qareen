'use client'

// Qareen home dashboard — greeting, daily rings, continue cards, daily ayah, weekly rhythm.
import { Link, useRouter } from '../router'
import { useSession } from '../store'
import { useApiData, apiGet } from '../api'
import { Ring, Spinner, EmptyState, Arabic, copyAyahToClipboard } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { audioUrlFor, usePlayer } from '../store'
import { BarChart, Bar, XAxis, ResponsiveContainer, Tooltip } from 'recharts'
import { SponsoredCard } from '../SponsoredCard'
import { quranDisplayAyahText } from '@/lib/arabic'
import { formatReadingTime } from '@/lib/reading-progress'

type Summary = {
  today: { ayahRead: number; minutesRead: number; ayahMemorized: number; revisionsDone: number; quizzesTaken: number; tajweedLessons: number } | null
  activity: { date: string; ayahRead: number; ayahMemorized: number; revisionsDone: number }[]
  streak: number
  lastRead: { surahId: number; ayah: number; surahName?: string; updatedAt?: string } | null
  surahProgress?: { surahId: number; lastAyah: number; secondsSpent: number; completedAt: string | null }[]
  statusDist: { NEW: number; LEARNING: number; DEVELOPING: number; STABLE: number }
  passagesTotal: number
  coveredAyat: number
  needsRevision: number
  avgAccuracy: number
  tajweedCompleted: number
  gamificationEnabled: boolean
}
type DueData = { dueNow: unknown[]; upcoming: { id: string; surahId: number; fromAyah: number; toAyah: number; dueDate: string; status: string }[] }
type DailyAyah = { surahId: number; ayahNumber: number; uthmani: string; translation: string; transliteration: string }
type Announcement = { id: string; body: string; author: string }

export default function Dashboard() {
  const { user, prefs, reciters } = useSession()
  const { navigate } = useRouter()
  const summary = useApiData<Summary>(user ? '/progress/summary' : null)
  const due = useApiData<DueData>(user ? '/hifz/review' : null)
  const daily = useApiData<DailyAyah>('/daily-ayah')
  const announcements = useApiData<{ posts: Announcement[] }>(user ? '/community/posts?announcementsOnly=1' : null)
  const lastPlayedReciter = usePlayer((s) => s.lastPlayedReciter)
  const playTracks = usePlayer((s) => s.playTracks)

  if (!user) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <EmptyState title="Your dashboard is one step away" icon="🌙" hint="Sign in to follow your reading, memorization, and revision — or continue exploring the Qur'an as a guest." />
        <div className="flex gap-3 justify-center">
          <Button onClick={() => navigate('/auth/signin')}>Sign in</Button>
          <Button variant="outline" onClick={() => navigate('/quran')}>Read as guest</Button>
        </div>
      </div>
    )
  }
  if (summary.loading || !summary.data) {
    return summary.error ? <div className="p-6 text-destructive text-sm">{summary.error}</div> : <Spinner />
  }
  const s = summary.data
  const today = s.today
  const rings = [
    { label: '📖 Reading', value: (today?.ayahRead ?? 0) / Math.max(1, prefs.dailyAyatReadGoal), color: 'var(--primary)', sub: `${today?.ayahRead ?? 0}/${prefs.dailyAyatReadGoal}` },
    { label: '🧠 Memorizing', value: (today?.ayahMemorized ?? 0) / Math.max(1, prefs.dailyAyatMemorizeGoal), color: 'var(--gold)', sub: `${today?.ayahMemorized ?? 0}/${prefs.dailyAyatMemorizeGoal}` },
    { label: '🔁 Revision', value: (today?.revisionsDone ?? 0) / 3, color: 'var(--chart-4)', sub: `${today?.revisionsDone ?? 0}/3` },
    { label: '✨ Tajweed', value: (today?.tajweedLessons ?? 0) / 1, color: 'var(--chart-3)', sub: `${today?.tajweedLessons ?? 0}/1` },
  ]
  const week = (s.activity ?? []).slice(-7).map((a) => ({
    day: new Date(a.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' }),
    read: a.ayahRead,
    memorized: a.ayahMemorized,
    revisions: a.revisionsDone,
  }))
  const dueCount = due.data?.dueNow?.length ?? 0
  const reciterName = reciters.find((r) => r.id === (lastPlayedReciter ?? prefs.defaultReciter))?.name ?? '—'

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5 pb-24">
      {/* greeting */}
      <div className="qareen-hero qareen-holo pattern-band rounded-2xl text-white p-6 relative overflow-hidden">
        <div className="relative">
          <div className="text-sm text-white/75">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold mt-1">
            Assalām alaykum, {user?.name ?? 'friend'}
          </h1>
          <p className="text-sm text-white/85 mt-1">
            {s.gamificationEnabled && s.streak > 0 ? `🔥 ${s.streak}-day rhythm of consistency. ` : '🌙 '}A gentle, steady portion today is enough.
          </p>
        </div>
      </div>

      {/* pinned announcements from the admin */}
      {(announcements.data?.posts ?? []).length > 0 && (
        <div className="space-y-2">
          {announcements.data!.posts.slice(0, 2).map((a) => (
            <Link key={a.id} to="/community">
              <Card className="rounded-2xl border-gold/50 bg-gold/[0.06] hover:shadow-sm transition-shadow">
                <CardContent className="p-3.5 flex items-start gap-3">
                  <span aria-hidden className="text-base leading-none mt-0.5">📢</span>
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-widest text-gold mb-0.5">Announcement · {a.author}</div>
                    <div className="text-sm line-clamp-2">{a.body}</div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <SponsoredCard placement="DASHBOARD" />

      {/* daily rings */}
      {s.gamificationEnabled && (
        <div className="grid grid-cols-4 gap-2">
          {rings.map((r) => (
            <Card key={r.label} className="rounded-2xl">
              <CardContent className="p-3 flex flex-col items-center">
                <Ring value={r.value} label={r.label} sub={r.sub} color={r.color} size={54} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* continue cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="rounded-2xl hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground mb-1">Continue reading</div>
            <div className="font-medium">{s.lastRead ? `${s.lastRead.surahName || `Surah ${s.lastRead.surahId}`} · ayah ${s.lastRead.ayah}` : 'Begin with Al-Fatiha'}</div>
            {s.lastRead && (() => {
              const p = s.surahProgress?.find((item) => item.surahId === s.lastRead!.surahId)
              if (!p) return null
              return (
                <div className="text-[11px] text-muted-foreground mt-1">
                  {formatReadingTime(p.secondsSpent)} read{p.completedAt ? ' · completed ✓' : ` · last ayah ${p.lastAyah}`}
                </div>
              )
            })()}
            <Button size="sm" className="mt-3" onClick={() => navigate(s.lastRead ? `/quran/${s.lastRead.surahId}` : '/quran/1', { ayah: s.lastRead?.ayah })}>
              Open reader
            </Button>
          </CardContent>
        </Card>
        <Card className="rounded-2xl hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground mb-1">Today&apos;s revision</div>
            <div className="font-medium">{dueCount > 0 ? `${dueCount} passage${dueCount === 1 ? '' : 's'} waiting` : 'All caught up — beautifully done'}</div>
            <Button size="sm" variant={dueCount ? 'default' : 'outline'} className="mt-3" disabled={!dueCount} onClick={() => navigate('/hifz/review')}>
              {dueCount ? 'Start revision' : 'View schedule'}
            </Button>
          </CardContent>
        </Card>
        <Card className="rounded-2xl hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground mb-1">Recently played reciter</div>
            <div className="font-medium truncate">{reciterName}</div>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate('/audio')}>Open library</Button>
          </CardContent>
        </Card>
      </div>

      {/* daily ayah */}
      {daily.data && (() => { const da = daily.data; return (
        <Card className="rounded-2xl border-gold/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs uppercase tracking-widest text-gold">Ayah of the day</div>
              <Badge variant="outline" className="border-gold/50 text-gold">{da.surahId}:{da.ayahNumber}</Badge>
            </div>
            <div className="text-center py-2">
              <Arabic text={quranDisplayAyahText(da.uthmani, da.surahId, da.ayahNumber)} size={Math.min(34, prefs.arabicFontSize)} className="leading-loose" />
            </div>
            <p className="text-sm text-muted-foreground text-center mt-3 leading-relaxed">{da.translation}</p>
            <div className="flex justify-center gap-2 mt-4">
              <Button
                size="sm"
                variant="outline"
                onClick={() => playTracks([{ surahId: da.surahId, ayahNumber: da.ayahNumber, label: `Ayah ${da.surahId}:${da.ayahNumber}` }], 0)}
              >
                ▶ Listen
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { copyAyahToClipboard(`Surah ${da.surahId}`, `${da.surahId}:${da.ayahNumber}`, da.uthmani, da.translation); toast.success('Copied with attribution') }}>
                Copy
              </Button>
              <Button size="sm" variant="ghost" onClick={() => navigate(`/quran/${da.surahId}`, { ayah: da.ayahNumber })}>In reader</Button>
            </div>
          </CardContent>
        </Card>
      ) })()}

      {/* weekly rhythm + memorization */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-3">📊 Weekly rhythm {s.gamificationEnabled && s.streak > 0 && <Badge variant="outline" className="ml-1">🔥 {s.streak} day{s.streak === 1 ? '' : 's'}</Badge>}</div>
            <div className="h-36">
              {week.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={week} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 12 }} />
                    <Bar dataKey="read" name="read" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="memorized" name="memorized" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="revisions" name="revisions" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-xs text-muted-foreground flex items-center h-full justify-center">Your week appears here as you read and revise.</div>
              )}
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-2">Memorization</div>
            {s.passagesTotal > 0 ? (
              <>
                <div className="text-2xl font-semibold text-primary">{s.coveredAyat} <span className="text-sm font-normal text-muted-foreground">ayat in your hifz plan</span></div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  <Badge variant="outline" className="text-primary border-primary/40">{s.statusDist.STABLE} stable</Badge>
                  <Badge variant="outline">{s.statusDist.DEVELOPING} developing</Badge>
                  <Badge variant="outline">{s.statusDist.LEARNING} learning</Badge>
                  {s.needsRevision > 0 && <Badge variant="outline" className="border-destructive/50 text-destructive">{s.needsRevision} need attention</Badge>}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">No passages yet. A Hifz plan takes one minute to create.</p>
            )}
            <div className="flex gap-2 mt-4">
              <Button size="sm" variant="outline" onClick={() => navigate('/hifz')}>Qareen Hifz</Button>
              <Button size="sm" variant="ghost" onClick={() => navigate('/quiz', { type: 'dailyReview' })}>Daily review quiz</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* quick access row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: 'Community', to: '/community', icon: '🤝' },
          { label: 'Tajweed Academy', to: '/tajweed', icon: '🕌' },
          { label: 'Bookmarks', to: '/bookmarks', icon: '🔖' },
          { label: 'Notes', to: '/notes', icon: '📝' },
        ].map((q) => (
          <Link key={q.to} to={q.to}>
            <Card className="rounded-2xl hover:shadow-sm transition-shadow">
              <CardContent className="p-3 text-center text-sm">
                <div aria-hidden className="mb-1">{q.icon}</div>
                {q.label}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}

