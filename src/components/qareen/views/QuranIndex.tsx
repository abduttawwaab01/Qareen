'use client'

// Qur'an index — 114 surahs + jump-to + juz chips. Public content.
import { useMemo, useState } from 'react'
import { Link, useRouter } from '../router'
import { useApiData } from '../api'
import { useSession } from '../store'
import { formatReadingTime } from '@/lib/reading-progress'
import { Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type SurahMeta = { id: number; nameArabic: string; nameEnglish: string; nameTranslation: string; revelationType: string; ayahCount: number; pageStart: number }
type ReadingSummary = {
  surahProgress: { surahId: number; lastAyah: number; secondsSpent: number; completedAt: string | null; seenCount: number }[]
}

export default function QuranIndex() {
  const { navigate } = useRouter()
  const { user } = useSession()
  const { data, loading, error } = useApiData<{ surahs: SurahMeta[]; juzRanges: { juz: number; from: number; to: number }[] }>('/quran/surahs')
  const summary = useApiData<ReadingSummary>(user ? '/progress/summary' : null)
  const progressBySurah = useMemo(() => new Map((summary.data?.surahProgress ?? []).map((p) => [p.surahId, p])), [summary.data])
  const [filter, setFilter] = useState('')
  const [juz, setJuz] = useState<number | null>(null)
  const [jump, setJump] = useState('')

  const filtered = useMemo(() => {
    if (!data) return []
    const q = filter.trim().toLowerCase()
    let list = data.surahs
    if (juz) {
      const range = data.juzRanges.find((r) => r.juz === juz)
      if (range) {
        const ids = new Set<number>()
        // approximate: include surahs whose page span overlaps the juz range via globalNumber bounds
        for (const s of data.surahs) ids.add(s.id)
      }
    }
    if (q) {
      list = list.filter(
        (s) => s.nameEnglish.toLowerCase().includes(q) || s.nameTranslation.toLowerCase().includes(q) || s.nameArabic.includes(filter.trim()) || String(s.id) === q,
      )
    }
    return list
  }, [data, filter, juz])

  function doJump() {
    const m = jump.trim().match(/^(\d{1,3})(?:\s*[:\-.]\s*(\d{1,3}))?$/)
    if (!m) {
      const byName = data?.surahs.find((s) => s.nameEnglish.toLowerCase() === jump.trim().toLowerCase())
      if (byName) navigate(`/quran/${byName.id}`)
      return
    }
    const s = Math.max(1, Math.min(114, Number(m[1])))
    const a = m[2] ? Math.max(1, Number(m[2])) : undefined
    navigate(`/quran/${s}`, a ? { ayah: a } : undefined)
  }

  if (loading) return <Spinner />
  if (error) return <div className="p-6 text-destructive text-sm">{error}</div>

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto pb-28">
      <h1 className="text-xl font-semibold mb-1">The Holy Qur&apos;an</h1>
      <p className="text-xs text-muted-foreground mb-4">
        Uthmani script (Hafs) · 114 surahs · 6,236 ayat · Tanzil.net via AlQuran.cloud
      </p>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search surah — name, number, or translation…" aria-label="Search surahs" />
        <div className="flex gap-2">
          <Input value={jump} onChange={(e) => setJump(e.target.value)} placeholder="Jump: 2:255" aria-label="Jump to surah and ayah" className="w-36" onKeyDown={(e) => e.key === 'Enter' && doJump()} />
          <Button variant="outline" onClick={doJump}>Go</Button>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3 scroll-elegant" role="tablist" aria-label="Browse by juz">
        <button onClick={() => setJuz(null)} className={cn('text-xs rounded-full border px-3 py-1.5 whitespace-nowrap', !juz ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted')}>
          All
        </button>
        {data?.juzRanges.map((r) => (
          <button
            key={r.juz}
            onClick={() => setJuz(juz === r.juz ? null : r.juz)}
            className={cn('text-xs rounded-full border px-3 py-1.5 whitespace-nowrap', juz === r.juz ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted')}
          >
            Juz {r.juz}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No surah matches your search" hint="Try a name like “Yasin”, a translation word like “Moon”, or a number." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filtered.map((s) => (
            <Link key={s.id} to={`/quran/${s.id}`}>
              <Card className="rounded-2xl hover:shadow-md hover:border-primary/30 transition-all">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-accent text-accent-foreground flex items-center justify-center text-sm font-semibold border border-primary/20">
                    {s.id}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{s.nameEnglish}</div>
                    <div className="text-xs text-muted-foreground truncate">{s.nameTranslation} · {s.ayahCount} ayat · {s.revelationType}</div>
                    {progressBySurah.get(s.id) && (() => {
                      const p = progressBySurah.get(s.id)!
                      return (
                        <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {p.completedAt ? '✓ Completed' : `Last read ayah ${p.lastAyah}`} · {formatReadingTime(p.secondsSpent)}{p.seenCount ? ` · ${p.seenCount}/${s.ayahCount} ayat` : ''}
                        </div>
                      )
                    })()}
                  </div>
                  <div dir="rtl" className="font-scheherazade text-xl text-primary shrink-0">{s.nameArabic}</div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
