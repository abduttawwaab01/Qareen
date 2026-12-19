'use client'

// Audio & reciter library — searchable catalog with verified coverage + attribution.
import { useMemo, useState } from 'react'
import { useSession, usePlayer } from '../store'
import { useRouter } from '../router'
import { useApiData, apiPost } from '../api'
import { Spinner } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type Reciter = { id: string; name: string; nameArabic: string | null; style: string; source: string; attribution: string; licenseStatus: string; coverage: string }

export default function AudioLibrary() {
  const { data, loading, error } = useApiData<{ reciters: Reciter[]; sourceNotice: string }>('/audio/reciters')
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; nameArabic: string; ayahCount: number }[] }>('/quran/surahs')
  const { user, prefs, savePrefs } = useSession()
  const player = usePlayer()
  const { navigate } = useRouter()
  const [q, setQ] = useState('')
  const [style, setStyle] = useState('all')
  const [surahId, setSurahId] = useState('112')

  const filtered = useMemo(() => {
    let list = data?.reciters ?? []
    const query = q.trim().toLowerCase()
    if (query) list = list.filter((r) => r.name.toLowerCase().includes(query) || (r.nameArabic ?? '').includes(q.trim()) || r.style.toLowerCase().includes(query))
    if (style !== 'all') list = list.filter((r) => r.style.toLowerCase() === style)
    return list
  }, [data, q, style])

  async function playSurah(reciter: Reciter) {
    const s = Number(surahId)
    const meta = surahs?.surahs.find((x) => x.id === s)
    if (!meta) return
    player.setReciter(reciter.id, reciter.name)
    player.playTracks(
      Array.from({ length: meta.ayahCount }, (_, i) => ({ surahId: s, ayahNumber: i + 1, label: `${meta.nameEnglish} ${s}:${i + 1}` })),
      0,
      { reciter: reciter.id, reciterName: reciter.name },
    )
    toast.success(`Playing ${meta.nameEnglish} — ${reciter.name}`)
  }

  if (loading) return <Spinner />
  if (error) return <div className="p-6 text-destructive text-sm">{error}</div>

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto pb-32">
      <h1 className="text-xl font-semibold">Recitation Library</h1>
      <p className="text-xs text-muted-foreground mb-4">
        {data?.reciters.length} verified reciters · streamed from everyayah.com · attribution preserved per reciter
      </p>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reciters by name or style…" aria-label="Search reciters" />
        <Select value={style} onValueChange={setStyle}>
          <SelectTrigger className="sm:w-44" aria-label="Filter by style"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All styles</SelectItem>
            <SelectItem value="murattal">Murattal</SelectItem>
            <SelectItem value="mujawwad">Mujawwad</SelectItem>
            <SelectItem value="tajweed-oriented">Tajweed-oriented</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex gap-2">
          <Select value={surahId} onValueChange={setSurahId}>
            <SelectTrigger className="w-44" aria-label="Choose surah to play"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-64">
              {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {prefs.defaultReciter && (
        <p className="text-[11px] text-muted-foreground mb-3">
          Your default: <strong>{data?.reciters.find((r) => r.id === prefs.defaultReciter)?.name ?? prefs.defaultReciter}</strong>. Choose a surah above, then press Play on a reciter — or tap a card to make it your default.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {filtered.map((r) => {
          const isDefault = prefs.defaultReciter === r.id
          return (
            <Card key={r.id} className={cn('rounded-2xl transition-all', isDefault ? 'border-primary' : 'hover:shadow-md')}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{r.name}</div>
                    <div className="flex gap-1.5 mt-1.5">
                      <Badge variant="outline" className="text-[10px]">{r.style}</Badge>
                      <Badge variant="outline" className="text-[10px]">{r.coverage === 'FULL_QURAN' ? 'Full Qur\'an' : r.coverage}</Badge>
                    </div>
                  </div>
                  <button
                    className={cn('h-8 w-8 rounded-full text-xs', isDefault ? 'bg-primary text-primary-foreground' : 'border text-muted-foreground')}
                    onClick={() => { void savePrefs({ defaultReciter: r.id }).catch(() => {}).catch(() => {}); player.setReciter(r.id, r.name); toast.success(`${r.name} is now your default reciter`) }}
                    aria-label={isDefault ? `${r.name} is your default` : `Set ${r.name} as default`}
                    title={isDefault ? 'Default reciter' : 'Set as default'}
                  >
                    {isDefault ? '✓' : '☆'}
                  </button>
                </div>
                <div className="flex gap-2 mt-3">
                  <Button size="sm" className="flex-1" onClick={() => playSurah(r)}>▶ Play selected surah</Button>
                  <Button size="sm" variant="outline" onClick={() => { player.setReciter(r.id, r.name); player.playTracks([{ surahId: 112, ayahNumber: 1, label: 'Al-Ikhlas 112:1' }, { surahId: 112, ayahNumber: 2, label: 'Al-Ikhlas 112:2' }, { surahId: 112, ayahNumber: 3, label: 'Al-Ikhlas 112:3' }, { surahId: 112, ayahNumber: 4, label: 'Al-Ikhlas 112:4' }], 0, { reciter: r.id, reciterName: r.name }) }}>Sample</Button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2.5 line-clamp-2">{r.attribution}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="mt-5 text-xs text-muted-foreground bg-muted/50 rounded-xl p-4 leading-relaxed">
        <strong>Compliance note.</strong> {data?.sourceNotice} Searching by ayah range is supported from the reader and quiz screens; download of third-party audio is intentionally unavailable until each provider&apos;s terms permit offline storage.
      </div>

      {!user && (
        <Card className="mt-4 rounded-2xl border-primary/30">
          <CardContent className="p-4 text-sm">
            Favorites, playback history, and resume position sync with an account.{' '}
            <button className="text-primary font-medium underline" onClick={() => navigate('/auth/signin')}>Sign in</button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
