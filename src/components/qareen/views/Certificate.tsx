'use client'

// Hifz certificate wallet — surah, juz and whole-Qur'an awards with export,
// print/PDF and share. Reading milestones are in-app rewards only.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from '../store'
import { useApiData } from '../api'
import { useRouter } from '../router'
import { EmptyState, Spinner } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { toast } from 'sonner'
import {
  CertificateArtwork,
  downloadCertificatePng,
  shareCertificatePng,
  type CertificateArtData,
} from '../CertificateArtwork'
import { cn } from '@/lib/utils'

type CertKind = 'SURAH' | 'JUZ' | 'QURAN'

type Cert = {
  id: string
  kind: CertKind
  scopeKey: string
  surahId: number | null
  juz: number | null
  serial: string
  title: string
  subtitle: string
  arabicTitle: string
  tierLabel: string
  recipientName: string
  recipientEmail: string | null
  issuedAt: string
  orgName: string
  ceoName: string
  ceoTitle: string
  signerName: string
  signerTitle: string
  signatureUrl: string
  footerNote: string
}

type SurahProgress = { id: number; nameEnglish: string; nameArabic: string; nameTranslation: string; ayahCount: number; stable: number; complete: boolean }
type JuzProgress = { juz: number; total: number; stable: number; complete: boolean }

type CertData = {
  certificate: { enabled: boolean; orgName: string; ceoName: string; ceoTitle: string; signerName: string; signerTitle: string; signatureUrl: string; footerNote: string }
  learner: { name: string; email: string; joinedAt: string }
  stats: { ayatRead: number; ayatMemorized: number; stablePassages: number }
  issued: Cert[]
  newlyIssued: Cert[]
  progress: {
    stableAyat: number
    totalAyat: number
    surahs: SurahProgress[]
    juz: JuzProgress[]
    quran: { total: number; stable: number; complete: boolean }
    completedSurahs: number
    completedJuz: number
    quranComplete: boolean
  }
  readingRewards: {
    totalAyatRead: number
    rewards: { id: string | null; rewardKey: string; title: string; detail: string; xp: number; earnedAt: string | null }[]
    next: { key: string; title: string; ayat: number; remaining: number } | null
  }
}

const TIER_META: Record<CertKind, { label: string; icon: string; blurb: string; accent: string }> = {
  SURAH: {
    label: 'Surah',
    icon: '🌿',
    blurb: 'Every ayah of a surah reaches Stable.',
    accent: 'from-emerald-50 to-amber-50 dark:from-emerald-950/40 dark:to-amber-950/20 border-emerald-700/25',
  },
  JUZ: {
    label: 'Juz',
    icon: '✧',
    blurb: 'Every ayah of a juz reaches Stable.',
    accent: 'from-sky-50 to-indigo-50 dark:from-sky-950/40 dark:to-indigo-950/30 border-sky-700/25',
  },
  QURAN: {
    label: "Whole Qur'an",
    icon: '۞',
    blurb: 'All 6,236 ayat of the Qur’an reach Stable.',
    accent: 'from-emerald-950/10 to-amber-100/50 dark:from-emerald-950/60 dark:to-amber-950/20 border-amber-600/35',
  },
}

function toArtData(c: Cert): CertificateArtData {
  return {
    kind: c.kind,
    title: c.title,
    subtitle: c.subtitle,
    arabicTitle: c.arabicTitle,
    recipientName: c.recipientName,
    serial: c.serial,
    issuedAt: c.issuedAt,
    orgName: c.orgName,
    ceoName: c.ceoName,
    ceoTitle: c.ceoTitle,
    signerName: c.signerName,
    signerTitle: c.signerTitle,
    signatureUrl: c.signatureUrl,
    footerNote: c.footerNote,
  }
}

function fmtDate(iso: string) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function Certificate() {
  const { user } = useSession()
  const { navigate, route } = useRouter()
  const { data, loading, error } = useApiData<CertData>(user ? '/certificate' : null)
  const [filter, setFilter] = useState<'ALL' | CertKind>('ALL')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState<'print' | 'share' | 'download' | null>(null)
  const artRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  useEffect(() => {
    const view = route.query.view
    if (!view || !data) return
    if (data.issued.some((c) => c.id === view)) setSelectedId(view)
  }, [route.query.view, data])

  const issued = data?.issued ?? []
  const selected = useMemo(() => issued.find((c) => c.id === selectedId) ?? null, [issued, selectedId])
  const filtered = useMemo(() => (filter === 'ALL' ? issued : issued.filter((c) => c.kind === filter)), [issued, filter])
  const counts = useMemo(() => ({
    SURAH: issued.filter((c) => c.kind === 'SURAH').length,
    JUZ: issued.filter((c) => c.kind === 'JUZ').length,
    QURAN: issued.filter((c) => c.kind === 'QURAN').length,
  }), [issued])

  // Keep the live SVG node for export; CertificateArtwork forwards the ref.
  const artNode = () => artRef.current?.querySelector('svg') as SVGSVGElement | null

  async function handlePrint() {
    if (!selected) return
    setBusy('print')
    try {
      await document.fonts?.ready
      window.setTimeout(() => window.print(), 60)
    } finally {
      window.setTimeout(() => setBusy(null), 400)
    }
  }

  async function handleDownload() {
    if (!selected) return
    const svg = artNode()
    if (!svg) return
    setBusy('download')
    try {
      await downloadCertificatePng(svg, selected)
      toast.success('Certificate PNG downloaded')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not download certificate')
    } finally {
      setBusy(null)
    }
  }

  async function handleShare() {
    if (!selected) return
    const svg = artNode()
    if (!svg) return
    setBusy('share')
    try {
      const result = await shareCertificatePng(svg, selected)
      if (result === 'shared') toast.success('Certificate shared')
      else toast.success('Certificate image saved — ready to share')
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return
      toast.error(e instanceof Error ? e.message : 'Could not share certificate')
    } finally {
      setBusy(null)
    }
  }

  if (!user) return <EmptyState icon="🏅" title="Sign in to view your Hifz certificates" />
  if (loading || !data) return error ? <div className="p-6 text-destructive text-sm">{error}</div> : <Spinner />

  const cert = data.certificate
  const p = data.progress
  const rw = data.readingRewards
  const overallPct = p.totalAyat ? Math.min(100, Math.round((p.stableAyat / p.totalAyat) * 100)) : 0
  const enabled = cert.enabled

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto pb-32 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">🏅 Hifz certificates</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Earned only through Hifz — each surah, each juz and the whole Qur’an has its own certificate, awarded when every ayah is Stable.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/hifz')}>Go to Hifz</Button>
        </div>
      </div>

      {!enabled && (
        <Card className="rounded-2xl border-amber-600/40 bg-amber-50/70 dark:bg-amber-950/20">
          <CardContent className="p-4 text-sm">
            Certificates are currently turned off by the administration. Your Hifz progress is still being tracked — eligible certificates will be issued when they are enabled again.
          </CardContent>
        </Card>
      )}

      {data.newlyIssued.length > 0 && (
        <Card className="rounded-2xl border-gold/50 bg-gold/[0.08]">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-gold-foreground">🎉 New certificate{data.newlyIssued.length > 1 ? 's' : ''} unlocked</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {data.newlyIssued.map((c) => c.title).join(' · ')}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.newlyIssued.slice(0, 3).map((c) => (
                <Button key={c.id} size="sm" onClick={() => setSelectedId(c.id)}>View {c.kind === 'SURAH' ? c.title : c.kind === 'JUZ' ? c.title : "Qur'an"}</Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Overall Hifz progress */}
      <Card className="rounded-2xl">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium">Hifz progress toward certificates</div>
              <div className="text-xs text-muted-foreground">{p.stableAyat.toLocaleString()} of {p.totalAyat.toLocaleString()} ayat Stable · {overallPct}%</div>
            </div>
            <Badge variant="outline" className="border-gold/50 text-gold-foreground">Stable ayat unlock certificates</Badge>
          </div>
          <Progress value={overallPct} className="h-2" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <TierStat icon="🌿" label="Surahs complete" value={`${p.completedSurahs}/114`} done={p.completedSurahs > 0} />
            <TierStat icon="✧" label="Juz complete" value={`${p.completedJuz}/30`} done={p.completedJuz > 0} />
            <TierStat icon="۞" label="Whole Qur’an" value={p.quranComplete ? 'Complete' : `${p.stableAyat.toLocaleString()}/6,236`} done={p.quranComplete} />
            <TierStat icon="🏅" label="Certificates earned" value={`${issued.length}`} done={issued.length > 0} />
          </div>
        </CardContent>
      </Card>

      {/* Wallet */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Your certificate wallet</h2>
            <p className="text-xs text-muted-foreground">Each tier has its own distinct design, serial number and verification record.</p>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {(['ALL', 'SURAH', 'JUZ', 'QURAN'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-xs min-h-[36px] transition-colors',
                  filter === k ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted/60',
                )}
              >
                {k === 'ALL' ? `All (${issued.length})` : k === 'QURAN' ? `Qur'an (${counts.QURAN})` : `${TIER_META[k].label} (${counts[k]})`}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <Card className="rounded-2xl border-dashed">
            <CardContent className="p-8 text-center space-y-2">
              <div className="text-4xl">🏅</div>
              <div className="font-medium text-sm">{issued.length === 0 ? 'Your first certificate is waiting for a completed Hifz scope' : 'No certificates in this tier yet'}</div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                Complete every ayah of a surah in Hifz and mark them Stable (through review or “I know this well”) to unlock the Surah certificate. Juz and whole-Qur’an certificates unlock the same way, automatically.
              </p>
              <Button size="sm" className="mt-2" onClick={() => navigate('/hifz')}>Continue Hifz</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((c) => {
              const meta = TIER_META[c.kind]
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={cn(
                    'group text-left rounded-2xl border bg-gradient-to-br p-3 transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    meta.accent,
                  )}
                >
                  <div className="rounded-xl overflow-hidden shadow-sm border border-black/5 bg-white/40">
                    <CertificateArtwork data={toArtData(c)} />
                  </div>
                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate flex items-center gap-1.5">
                        <span>{meta.icon}</span>{c.title}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">{c.tierLabel} · {fmtDate(c.issuedAt)}</div>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">{c.kind === 'QURAN' ? "Qur'an" : c.kind}</Badge>
                  </div>
                  <div className="mt-1 text-[10px] font-mono text-muted-foreground truncate">{c.serial}</div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Progress details */}
      <section className="grid lg:grid-cols-2 gap-3">
        <Card className="rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">Surah progress</div>
              <Badge variant="outline">{p.completedSurahs}/114 complete</Badge>
            </div>
            <div className="max-h-72 overflow-y-auto overscroll-contain touch-pan-y scroll-elegant pr-1 space-y-1.5">
              {p.surahs.map((s) => {
                const pct = s.ayahCount ? Math.round((s.stable / s.ayahCount) * 100) : 0
                return (
                  <div key={s.id} className={cn('rounded-xl border px-3 py-2', s.complete && 'border-primary/40 bg-primary/[0.04]')}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium truncate">{s.id}. {s.nameEnglish} <span className="text-muted-foreground font-normal">· {s.ayahCount} ayat</span></span>
                      <span className={cn('shrink-0 tabular-nums', s.complete ? 'text-primary font-semibold' : 'text-muted-foreground')}>{s.stable}/{s.ayahCount} {s.complete ? '✓' : ''}</span>
                    </div>
                    <Progress value={pct} className="h-1.5 mt-1.5" />
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">Juz progress</div>
              <Badge variant="outline">{p.completedJuz}/30 complete</Badge>
            </div>
            <div className="max-h-72 overflow-y-auto overscroll-contain touch-pan-y scroll-elegant pr-1 space-y-1.5">
              {p.juz.map((j) => {
                const pct = j.total ? Math.round((j.stable / j.total) * 100) : 0
                return (
                  <div key={j.juz} className={cn('rounded-xl border px-3 py-2', j.complete && 'border-primary/40 bg-primary/[0.04]')}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium">Juz {j.juz}</span>
                      <span className={cn('shrink-0 tabular-nums', j.complete ? 'text-primary font-semibold' : 'text-muted-foreground')}>{j.stable}/{j.total} {j.complete ? '✓' : ''}</span>
                    </div>
                    <Progress value={pct} className="h-1.5 mt-1.5" />
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* In-app reading rewards */}
      <Card className="rounded-2xl border-gold/30">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-sm font-medium">📖 Reading milestones — in-app rewards</div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Reading completion is celebrated inside Qareen with milestones and XP only. It never issues a certificate — certificates are for Hifz.
              </p>
            </div>
            <Badge variant="outline" className="border-gold/50 text-gold-foreground">In-app only</Badge>
          </div>
          <div className="text-xs text-muted-foreground">
            {rw.totalAyatRead.toLocaleString()} ayat read in total
            {rw.next ? ` · ${rw.next.remaining.toLocaleString()} ayat to “${rw.next.title}”` : ' · all reading milestones reached'}
          </div>
          {rw.next && <Progress value={Math.min(100, Math.round((rw.totalAyatRead / rw.next.ayat) * 100))} className="h-2" />}
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'read-100', label: '100 ayat' },
              { key: 'read-500', label: '500 ayat' },
              { key: 'read-1000', label: '1,000 ayat' },
              { key: 'read-3000', label: '3,000 ayat' },
              { key: 'read-6236', label: '6,236 ayat' },
            ].map((m) => {
              const earned = rw.rewards.find((r) => r.rewardKey === m.key)
              return (
                <div
                  key={m.key}
                  className={cn(
                    'rounded-xl border px-3 py-2 text-xs min-w-[104px]',
                    earned ? 'border-gold/60 bg-gold/[0.1]' : 'opacity-55 border-dashed',
                  )}
                  title={earned?.detail || 'Keep reading to unlock this in-app milestone'}
                >
                  <div className="font-medium flex items-center gap-1"><span>{earned ? '✨' : '🔒'}</span>{m.label}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{earned ? `+${earned.xp} XP` : 'Locked'}</div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Certificate viewer */}
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedId(null)
            if (route.query.view) navigate('/certificate')
          }
        }}
      >
        <DialogContent className="w-[calc(100%-1rem)] max-w-5xl sm:max-w-5xl max-h-[94dvh] overflow-y-auto overscroll-contain p-3 sm:p-5 rounded-2xl gap-3">
          {selected && (
            <>
              <DialogHeader className="pr-8">
                <DialogTitle className="text-base flex items-center gap-2">
                  {TIER_META[selected.kind].icon} {selected.title}
                  <Badge variant="outline" className="text-[10px]">{selected.kind === 'QURAN' ? "Qur'an" : selected.kind}</Badge>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {selected.tierLabel} · Serial <span className="font-mono">{selected.serial}</span> · Awarded {fmtDate(selected.issuedAt)}
                </DialogDescription>
              </DialogHeader>

              <div ref={artRef} className="certificate-print-root rounded-xl overflow-hidden shadow-sm border border-gold/30 bg-white">
                <CertificateArtwork data={toArtData(selected)} svgRef={svgRef} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={handlePrint} disabled={busy !== null}>
                  {busy === 'print' ? 'Preparing…' : '🖨 Print / Save PDF'}
                </Button>
                <Button size="sm" variant="outline" onClick={handleDownload} disabled={busy !== null}>
                  {busy === 'download' ? 'Rendering…' : '⇩ Download PNG'}
                </Button>
                <Button size="sm" variant="outline" onClick={handleShare} disabled={busy !== null}>
                  {busy === 'share' ? 'Preparing…' : '↗ Share'}
                </Button>
                <div className="text-[11px] text-muted-foreground sm:ml-auto">
                  Verify by serial <span className="font-mono">{selected.serial}</span> · {selected.recipientName}
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Print or save as PDF (A4 landscape) for the highest-quality keepsake. A certificate is only issued when every ayah of its scope is Stable in Hifz.
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function TierStat({ icon, label, value, done }: { icon: string; label: string; value: string; done?: boolean }) {
  return (
    <div className={cn('rounded-xl border p-3', done && 'border-primary/35 bg-primary/[0.04]')}>
      <div className={cn('text-lg font-semibold tabular-nums flex items-center gap-1.5', done && 'text-primary')}>
        <span className="text-sm">{icon}</span>{value}
      </div>
      <div className="text-[11px] text-muted-foreground mt-0.5">{label}</div>
    </div>
  )
}
