'use client'

// Revision calendar — due queue, upcoming schedule, transparent status.
import { Link, useRouter } from '../router'
import { apiPatch, useApiData } from '../api'
import { useSession } from '../store'
import { Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'

type Passage = { id: string; surahId: number; fromAyah: number; toAyah: number; status: string; intervalDays: number; dueDate: string; timesReviewed: number; lapseCount: number; needsRevision: boolean }

export default function HifzReview() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const { data, loading, refetch } = useApiData<{ dueNow: Passage[]; upcoming: Passage[] }>(user ? '/hifz/review' : null)

  if (!user) return <EmptyState icon="🗓" title="Sign in to see your revision calendar" />
  if (loading) return <Spinner />
  if (!data) return null

  async function markStable(p: Passage) {
    try {
      const res = await apiPatch<{ awards?: { id: string; title: string; tierLabel?: string }[] }>('/hifz/passages', { id: p.id, confidence: 5 })
      const awards = res.awards ?? []
      if (awards.length > 0) {
        toast.success(`Hifz certificate unlocked: ${awards.map((a) => a.title).join(' · ')}`, {
          description: 'Every ayah in this scope is now Stable.',
          action: { label: 'View certificate', onClick: () => navigate('/certificate', { view: awards[0].id }) },
        })
      } else {
        toast.success(`Surah ${p.surahId}:${p.fromAyah} marked stable — scheduled in 30 days`)
      }
      refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    }
  }

  // group upcoming by date
  const byDate = new Map<string, Passage[]>()
  for (const p of data.upcoming) {
    const day = new Date(p.dueDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    const list = byDate.get(day) ?? []
    list.push(p)
    byDate.set(day, list)
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32 space-y-5">
      <h1 className="text-xl font-semibold">Revision calendar</h1>
      <p className="text-xs text-muted-foreground">Revision is the quiet secret of hifz. Your schedule adapts to every honest rating.</p>

      {data.dueNow.length > 0 && (
        <Card className="rounded-2xl border-primary/40 bg-accent/40">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <div className="font-medium">{data.dueNow.length} ayah session{data.dueNow.length === 1 ? '' : 's'} due now</div>
              <div className="text-xs text-muted-foreground">One ayah per session, hardest first.</div>
            </div>
            <Button onClick={() => navigate('/hifz/session')}>Begin</Button>
          </CardContent>
        </Card>
      )}

      {data.dueNow.length === 0 && data.upcoming.length === 0 && (
        <EmptyState icon="🌿" title="No passages scheduled yet" hint="Create a Hifz plan or add a passage from the reader to begin." />
      )}

      {data.dueNow.length > 0 && (
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-3">Due now</div>
            <div className="space-y-2">
              {data.dueNow.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm">
                  <div>
                    <span className="font-medium">{p.surahId}:{p.fromAyah}{p.toAyah > p.fromAyah ? `–${p.toAyah}` : ''}</span>
                    <span className="text-xs text-muted-foreground ml-2">{p.timesReviewed}× reviewed{p.lapseCount ? ` · ${p.lapseCount} lapses` : ''}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <Badge variant="outline" className="text-[10px]">{p.status}</Badge>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate(`/hifz/session?passage=${p.id}`)}>Practice</Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {[...byDate.entries()].map(([day, list]) => (
        <Card key={day} className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-3">{day}</div>
            <div className="flex flex-wrap gap-2">
              {list.map((p) => (
                <div key={p.id} className="rounded-full border text-xs px-3 py-1.5 flex items-center gap-1.5">
                  <span className="font-medium">{p.surahId}:{p.fromAyah}</span>
                  <button
                    className="text-muted-foreground underline decoration-dotted"
                    onClick={() => markStable(p)}
                    aria-label={`Mark surah ${p.surahId} ayah ${p.fromAyah} as stable`}
                    title="I know this well — mark stable"
                  >
                    ✓
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      <p className="text-[10px] text-muted-foreground">
        Scheduling uses an SM-2-derived algorithm with transparent intervals; tap ✓ on any passage you know confidently to pull it forward.
        <Link to="/hifz" className="text-primary ml-1">Back to Hifz →</Link>
      </p>
    </div>
  )
}
