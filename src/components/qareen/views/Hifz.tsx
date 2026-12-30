'use client'

// Qareen Hifz — memorization dashboard: plans, due queue, passage statuses.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useRouter } from '../router'
import { apiDelete, apiPost, useApiData } from '../api'
import { useSession } from '../store'
import { Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type Plan = { id: string; name: string; planType: string; targetAyatPerDay: number; cadenceDays?: number; isActive: boolean; passages: { id: string; status: string; dueDate: string }[] }
type Passage = { id: string; surahId: number; fromAyah: number; toAyah: number; status: string; needsRevision: boolean; confidence: number; intervalDays: number; dueDate: string; timesReviewed: number; lapseCount: number }

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  NEW: { label: 'New', cls: 'bg-muted' },
  LEARNING: { label: 'Learning', cls: 'border-chart-4 text-chart-4' },
  DEVELOPING: { label: 'Developing', cls: 'border-primary text-primary' },
  STABLE: { label: 'Stable', cls: 'bg-primary text-primary-foreground border-primary' },
}

/** Fold Arabic diacritics and common letter variants so plain searches like “الكهف” match. */
function normalizeArabicSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
}

export default function Hifz() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const plans = useApiData<{ plans: Plan[] }>(user ? '/hifz/plans' : null)
  const passages = useApiData<{ passages: Passage[] }>(user ? '/hifz/passages' : null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [surahQuery, setSurahQuery] = useState('')
  const surahListRef = useRef<HTMLDivElement | null>(null)
  const [surahId, setSurahId] = useState('67')
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('10')
  const [perDay, setPerDay] = useState(5)
  const [planType, setPlanType] = useState('daily')
  const [cadenceDays, setCadenceDays] = useState(7)
  const [name, setName] = useState('')
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; nameArabic: string; nameTranslation: string; ayahCount: number }[] }>('/quran/surahs')

  const filteredSurahs = useMemo(() => {
    const list = surahs?.surahs ?? []
    const q = normalizeArabicSearch(surahQuery)
    if (!q) return list
    return list.filter((s) =>
      normalizeArabicSearch(`${s.id} ${s.nameEnglish} ${s.nameTranslation} ${s.nameArabic}`).includes(q),
    )
  }, [surahs, surahQuery])

  useEffect(() => {
    if (!pickerOpen) return
    setSurahQuery('')
    const t = window.setTimeout(() => {
      const selectedRow = surahListRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
      selectedRow?.scrollIntoView({ block: 'center' })
    }, 90)
    return () => window.clearTimeout(t)
  }, [pickerOpen])

  function chooseSurah(s: { id: number; nameEnglish: string; ayahCount: number }) {
    setSurahId(String(s.id))
    setFrom('1')
    setTo(String(Math.min(10, s.ayahCount)))
    setPickerOpen(false)
  }

  if (!user) {
    return (
      <div className="p-6 max-w-xl mx-auto">
        <EmptyState icon="🧠" title="Qareen Hifz needs an account" hint="Memorization plans and revision schedules sync securely across your devices." />
        <div className="flex justify-center gap-3">
          <Button onClick={() => navigate('/auth/signin')}>Sign in</Button>
          <Button variant="outline" onClick={() => navigate('/auth/register')}>Create account</Button>
        </div>
      </div>
    )
  }
  if (plans.loading || passages.loading || !passages.data) return <Spinner />

  const all = passages.data.passages
  const now = Date.now()
  const due = all.filter((p) => new Date(p.dueDate).getTime() <= now)
  const counts = { NEW: 0, LEARNING: 0, DEVELOPING: 0, STABLE: 0 } as Record<string, number>
  for (const p of all) counts[p.status] = (counts[p.status] ?? 0) + 1
  const covered = all.reduce((s, p) => s + (p.toAyah - p.fromAyah + 1), 0)
  const lapsing = all.filter((p) => p.needsRevision)

  async function createPlan() {
    try {
      const res = await apiPost<{ passagesCreated: number }>('/hifz/plans', {
        name: name || undefined,
        planType,
        cadenceDays,
        targetAyatPerDay: perDay,
        surahId: Number(surahId),
        fromAyah: Number(from) || 1,
        toAyah: Number(to) || 1,
      })
      toast.success(`Plan created — ${res.passagesCreated} one-ayah sessions paced ${planType}`)
      setDialogOpen(false)
      plans.refetch()
      passages.refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    }
  }

  async function deletePlan(plan: Plan) {
    if (!window.confirm(`Delete “${plan.name}” and its passages? This cannot be undone.`)) return
    try {
      await apiDelete('/hifz/plans', { id: plan.id })
      toast.success('Plan deleted')
      plans.refetch()
      passages.refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete plan')
    }
  }

  async function deletePassage(id: string) {
    if (!window.confirm('Remove this passage from Hifz?')) return
    try {
      await apiDelete('/hifz/passages', { id })
      toast.success('Passage removed')
      passages.refetch()
      plans.refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not remove passage')
    }
  }

  const selected = surahs?.surahs.find((s) => s.id === Number(surahId))

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto pb-32 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">🌿 Qareen Hifz</h1>
          <p className="text-xs text-muted-foreground mt-1">Memorize one ayah per session — revise on a schedule that adapts to you.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" onClick={() => navigate('/certificate')}>🏅 Certificates</Button>
          <Button onClick={() => setDialogOpen(true)}>New plan</Button>
        </div>
      </div>

      {/* stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Stat label="📿 Ayat in plan" value={covered} />
        <Stat label="🔔 Due now" value={due.length} accent={due.length > 0} />
        <Stat label="🌳 Stable" value={counts.STABLE ?? 0} />
        <Stat label="⚠️ Need attention" value={lapsing.length} accent={lapsing.length > 0} />
      </div>

      {/* due banner */}
      <Card className="qareen-hero qareen-holo rounded-2xl text-white border-0">
        <CardContent className="p-5 flex items-center justify-between gap-3">
          <div>
            <div className="font-medium">{due.length > 0 ? `${due.length} ayah${due.length === 1 ? '' : ' sessions'} ready for revision` : 'No revision is due — practice is still open'}</div>
            <div className="text-sm text-white/80 mt-0.5">
              {due.length > 0
                ? 'One ayah at a time, with calm recall and gentle rating. You can also practise any ayah whenever you wish.'
                : 'Your plan paces revisions, but Hifz is never locked. Memorize or review any ayah today if you want to.'}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            {due.length > 0 && (
              <Button className="qareen-gold-button bg-[var(--gold-solid)] text-white hover:bg-[var(--gold-solid)]" onClick={() => navigate('/hifz/session')}>
                Begin due session
              </Button>
            )}
            <Button
              variant={due.length > 0 ? 'outline' : 'secondary'}
              className={due.length > 0 ? 'bg-background/10 text-white border-white/30' : 'qareen-gold-button bg-[var(--gold-solid)] text-white'}
              disabled={all.length === 0}
              onClick={() => navigate('/hifz/session?free=1')}
            >
              {due.length > 0 ? 'Practice anytime' : 'Practice now'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* status legend */}
      <div className="flex flex-wrap gap-2 text-xs">
        {(['NEW', 'LEARNING', 'DEVELOPING', 'STABLE'] as const).map((k) => (
          <Badge key={k} variant="outline" className={STATUS_LABEL[k].cls}>{STATUS_LABEL[k].label} · {counts[k] ?? 0}</Badge>
        ))}
      </div>

      {/* lapsing passages */}
      {lapsing.length > 0 && (
        <Card className="rounded-2xl border-destructive/40">
          <CardContent className="p-4">
            <div className="text-sm font-medium text-destructive mb-2">Ayat asking for extra attention</div>
            <div className="space-y-1.5">
              {lapsing.slice(0, 5).map((p) => (
                <div key={p.id} className="text-xs text-muted-foreground">
                  Surah {p.surahId}:{p.fromAyah} · lapsed {p.lapseCount}× — revisiting them slowly, without pressure, is exactly right.
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* passages table */}
      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <div className="text-sm font-medium mb-3">Your ayat ({all.length})</div>
          {all.length === 0 ? (
            <div className="text-sm text-muted-foreground py-8 text-center">Create your first plan above — 5 ayat a day means 5 calm, one-ayah sessions.</div>
          ) : (
            <div className="space-y-1.5 max-h-96 overflow-y-auto scroll-elegant pr-1">
              {all.map((p) => {
                const dueTs = new Date(p.dueDate).getTime()
                const isDue = dueTs <= now
                const st = STATUS_LABEL[p.status] ?? STATUS_LABEL.NEW
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 text-sm rounded-xl border px-3 py-2.5">
                    <div className="min-w-0">
                      <span className="font-medium">{p.surahId}:{p.fromAyah}{p.toAyah > p.fromAyah ? `–${p.toAyah}` : ''}</span>
                      <span className="text-xs text-muted-foreground ml-2">due {isDue ? 'now' : new Date(p.dueDate).toLocaleDateString()} · reviewed {p.timesReviewed}×</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="outline" className={st.cls}>{st.label}</Badge>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => navigate(`/hifz/session?passage=${p.id}`)}>Practice</Button>
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => deletePassage(p.id)} aria-label={`Remove passage ${p.surahId}:${p.fromAyah}`}>Remove</Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* plans */}
      {plans.data && plans.data.plans.length > 0 && (
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-3">Plans</div>
            <div className="space-y-2">
              {plans.data.plans.map((pl) => (
                <div key={pl.id} className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{pl.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {pl.planType} · every {pl.cadenceDays ?? (pl.planType === 'weekly' ? 7 : pl.planType === 'monthly' ? 30 : 1)} day(s) · {pl.targetAyatPerDay} ayat/day, one ayah per session · {pl.passages.length} sessions
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link to="/hifz/review" className="text-xs text-primary font-medium">Schedule →</Link>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive" onClick={() => deletePlan(pl)}>Delete</Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* plan dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md w-[calc(100%-1rem)] max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">New Hifz plan</DialogTitle>
            <DialogDescription className="text-xs">Each ayah is memorized in its own session — e.g. 5 ayat/day gives 5 sessions a day. Paced daily, weekly, monthly or by your own interval; the plan guides, never forces.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Surah</Label>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="mt-1.5 w-full min-h-[44px] rounded-md border bg-background px-3 py-2 text-left text-sm flex items-center justify-between gap-2 hover:bg-muted/40 active:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-haspopup="dialog"
                aria-expanded={pickerOpen}
              >
                <span className="truncate">
                  {selected ? `${selected.id}. ${selected.nameEnglish} (${selected.ayahCount} ayat)` : 'Choose a surah'}
                </span>
                <span className="text-muted-foreground text-xs shrink-0">▾</span>
              </button>
              <p className="text-[10px] text-muted-foreground mt-1">Tap to search or scroll through all 114 surahs.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>From ayah</Label>
                <Input inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1.5" />
              </div>
              <div>
                <Label>To ayah</Label>
                <Input inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1.5" />
              </div>
            </div>
            <div>
              <Label>Ayat per day · {perDay}</Label>
              <Slider className="mt-2" value={[perDay]} min={1} max={15} step={1} onValueChange={(v) => setPerDay(v[0])} />
              <p className="text-[10px] text-muted-foreground mt-1">{perDay} ayat/day = {perDay} one-ayah session{perDay === 1 ? '' : 's'} per day. Move to the next ayah once the current one is memorized.</p>
            </div>
            <div>
              <Label>Plan rhythm</Label>
              <Select value={planType} onValueChange={setPlanType}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="custom">Custom interval</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {planType === 'custom' && (
              <div>
                <Label>Every how many days?</Label>
                <Input
                  inputMode="numeric"
                  min={1}
                  max={365}
                  value={cadenceDays}
                  onChange={(e) => setCadenceDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                  className="mt-1.5"
                />
                <p className="text-[10px] text-muted-foreground mt-1">The first day's ayat are due today; later days follow this interval.</p>
              </div>
            )}
            <div>
              <Label>Name (optional)</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${selected?.nameEnglish ?? 'Surah'} ${from}–${to}`} className="mt-1.5" />
            </div>
            <p className="text-[10px] text-muted-foreground">Range: {selected ? `surah ${selected.nameEnglish} has ${selected.ayahCount} ayat` : ''} · from – to inclusive</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={createPlan}>Create plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Searchable, touch-friendly surah picker */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="z-[70] p-0 gap-0 max-w-md w-[calc(100%-1rem)] max-h-[88dvh] rounded-2xl flex flex-col overflow-hidden">
          <DialogHeader className="p-4 pb-2 border-b shrink-0 pr-10">
            <DialogTitle className="text-base">Choose a surah</DialogTitle>
            <DialogDescription className="text-xs">Search by name or number, or scroll the full list.</DialogDescription>
          </DialogHeader>
          <div className="px-4 py-3 shrink-0">
            <Input
              autoFocus
              value={surahQuery}
              onChange={(e) => setSurahQuery(e.target.value)}
              placeholder="Search surah — e.g. Al-Mulk, 67, الكهف…"
              className="min-h-[44px]"
              aria-label="Search surahs"
              inputMode="search"
            />
          </div>
          <div
            ref={surahListRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-2 pb-3"
            style={{ WebkitOverflowScrolling: 'touch' }}
            role="listbox"
            aria-label="Surahs"
          >
            {filteredSurahs.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-muted-foreground">
                No surah matches “{surahQuery.trim()}”.
              </div>
            ) : (
              filteredSurahs.map((s) => {
                const isSelected = s.id === Number(surahId)
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => chooseSurah(s)}
                    className={cn(
                      'w-full min-h-[48px] rounded-xl px-3 py-2 text-left flex items-center justify-between gap-2 text-sm transition-colors',
                      isSelected ? 'bg-primary text-primary-foreground font-medium' : 'hover:bg-muted/70 active:bg-muted',
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={cn(
                        'h-7 w-9 shrink-0 rounded-lg border text-[11px] inline-flex items-center justify-center tabular-nums',
                        isSelected ? 'border-primary-foreground/30 bg-primary-foreground/10' : 'bg-background text-muted-foreground',
                      )}>
                        {s.id}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{s.nameEnglish}</span>
                        <span className={cn('block truncate text-[11px] leading-snug', isSelected ? 'opacity-80' : 'text-muted-foreground')}>
                          {s.nameTranslation}
                          {s.nameArabic ? (
                            <>
                              {' · '}
                              <span lang="ar" dir="rtl" className="font-amiri text-[12px] leading-none align-baseline">
                                {s.nameArabic}
                              </span>
                            </>
                          ) : null}
                        </span>
                      </span>
                    </span>
                    <span className={cn('text-[11px] shrink-0', isSelected ? 'opacity-85' : 'text-muted-foreground')}>
                      {s.ayahCount} ayat
                    </span>
                  </button>
                )
              })
            )}
          </div>
          <div className="p-3 border-t shrink-0 text-center">
            <Button variant="ghost" size="sm" onClick={() => setPickerOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <div className={`text-2xl font-semibold ${accent ? 'text-primary' : ''}`}>{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  )
}
