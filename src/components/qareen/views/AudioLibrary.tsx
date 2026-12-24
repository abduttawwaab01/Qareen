'use client'

// Audio & reciter library — full verified catalog with filters + attribution.
import { useMemo, useState } from 'react'
import { useSession, usePlayer, type ReciterInfo } from '../store'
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

type Reciter = ReciterInfo & { id: string; name: string }
type Api = { reciters: Reciter[]; sourceNotice: string; total?: number }

export default function AudioLibrary() {
  const { data, loading, error } = useApiData<Api>('/audio/reciters')
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; nameArabic: string; ayahCount: number }[] }>('/quran/surahs')
  const { user, prefs, savePrefs } = useSession()
  const player = usePlayer()
  const { navigate } = useRouter()
  const favorites = useApiData<{ favorites: string[] }>(user ? '/audio/favorites' : null)
  const [q, setQ] = useState('')
  const [style, setStyle] = useState('all')
  const [source, setSource] = useState('all')
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [surahId, setSurahId] = useState('112')
  const [showCount, setShowCount] = useState(60)

  const filtered = useMemo(() => {
    let list = data?.reciters ?? []
    const query = q.trim().toLowerCase()
    if (query) {
      list = list.filter((r) =>
        r.name.toLowerCase().includes(query) ||
        (r.riwayah || '').toLowerCase().includes(query) ||
        (r.style || '').toLowerCase().includes(query) ||
        (r.country || '').toLowerCase().includes(query) ||
        (r.mushaf || '').toLowerCase().includes(query) ||
        (r.source || '').toLowerCase().includes(query)
      )
    }
    if (source !== 'all') list = list.filter((r) => (r.source || '') === source)
    if (style !== 'all') list = list.filter((r) => (r.style || '').toLowerCase().includes(style))
    if (onlyFavorites) list = list.filter((r) => (favorites.data?.favorites ?? []).includes(r.id))
    return list
  }, [data, q, style, source, onlyFavorites, favorites.data])

  const visible = filtered.slice(0, showCount)

  async function playSurah(reciter: Reciter) {
    const s = Number(surahId)
    const meta = surahs?.surahs.find((x) => x.id === s)
    if (!meta) return
    player.setReciter(reciter.id, reciter.name)
    if (reciter.custom && reciter.tracks?.length) {
      const matching = reciter.tracks.filter((t) => t.url && (t.surahId === s || t.surahId === null))
      const queue = (matching.length ? matching : reciter.tracks.filter((t) => t.url)).map((t, i) => ({
        surahId: t.surahId || s, ayahNumber: t.ayahNumber || 1, label: t.title, url: t.url || undefined,
      }))
      if (!queue.length) { toast.error('No playable audio for this reciter yet'); return }
      player.playTracks(queue, 0, { reciter: reciter.id, reciterName: reciter.name })
      toast.success(`Playing ${reciter.name}`)
      return
    }
    // For ayah-level reciters we queue ayat; for surah-level the store collapses to one surah track.
    player.playTracks(
      Array.from({ length: meta.ayahCount }, (_, i) => ({ surahId: s, ayahNumber: i + 1, label: `${meta.nameEnglish} ${s}:${i + 1}` })),
      0,
      { reciter: reciter.id, reciterName: reciter.name },
    )
    toast.success(`Playing ${meta.nameEnglish} — ${reciter.name}`)
  }

  function playSample(reciter: Reciter) {
    player.setReciter(reciter.id, reciter.name)
    if (reciter.custom && reciter.tracks?.length) {
      const first = reciter.tracks.find((t) => t.url)
      if (first?.url) {
        player.playTracks([{ surahId: first.surahId || 112, ayahNumber: first.ayahNumber || 1, label: first.title, url: first.url }], 0, { reciter: reciter.id, reciterName: reciter.name })
        toast.success(`Playing ${first.title}`)
      }
      return
    }
    if (reciter.level === 'ayah' || reciter.source === 'everyayah' || reciter.urlTemplate?.includes('AAA')) {
      player.playTracks(
        [1, 2, 3, 4].map((n) => ({ surahId: 112, ayahNumber: n, label: `Al-Ikhlas 112:${n}` })),
        0,
        { reciter: reciter.id, reciterName: reciter.name },
      )
    } else {
      player.playTracks(
        [{ surahId: 112, ayahNumber: 1, label: 'Al-Ikhlas (full surah)', surahLevel: true }],
        0,
        { reciter: reciter.id, reciterName: reciter.name },
      )
    }
  }

  if (loading) return <Spinner />
  if (error) return <div className="p-6 text-destructive text-sm">{error}</div>

  const total = data?.reciters.length ?? 0

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto pb-32">
      <h1 className="text-xl font-semibold">Recitation Library</h1>
      <p className="text-xs text-muted-foreground mb-4">
        {total} verified reciters · EveryAyah (ayah-level) + QuranCentral & MP3Quran (full-surah) · attribution preserved per reciter
      </p>

      <div className="flex flex-col gap-2 mb-4">
        <Input value={q} onChange={(e) => { setQ(e.target.value); setShowCount(60) }} placeholder="Search by reciter name, riwayah, country, style…" aria-label="Search reciters" />
        <div className="flex flex-col sm:flex-row gap-2">
          <Select value={source} onValueChange={(v) => { setSource(v); setShowCount(60) }}>
            <SelectTrigger className="sm:w-48" aria-label="Filter by source"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="everyayah">EveryAyah (ayah-level)</SelectItem>
              <SelectItem value="qurancentral">QuranCentral (surah)</SelectItem>
              <SelectItem value="mp3quran">MP3Quran (surah)</SelectItem>
              <SelectItem value="custom">Admin-added reciters</SelectItem>
              <SelectItem value="podcast">Podcast recitations</SelectItem>
            </SelectContent>
          </Select>
          <Select value={style} onValueChange={(v) => { setStyle(v); setShowCount(60) }}>
            <SelectTrigger className="sm:w-44" aria-label="Filter by style"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All styles</SelectItem>
              <SelectItem value="murattal">Murattal</SelectItem>
              <SelectItem value="mujawwad">Mujawwad</SelectItem>
              <SelectItem value="muallim">Muallim (teaching)</SelectItem>
            </SelectContent>
          </Select>
          {user && (
            <Button size="sm" variant={onlyFavorites ? 'default' : 'outline'} className="sm:w-auto" onClick={() => { setOnlyFavorites((v) => !v); setShowCount(60) }}>
              ♥ Favourites {favorites.data?.favorites.length ? `(${favorites.data.favorites.length})` : ''}
            </Button>
          )}
          <Select value={surahId} onValueChange={setSurahId}>
            <SelectTrigger className="sm:w-52" aria-label="Choose surah to play"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-64">
              {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {prefs.defaultReciter && (
        <p className="text-[11px] text-muted-foreground mb-3">
          Your default: <strong>{data?.reciters.find((r) => r.id === prefs.defaultReciter)?.name ?? prefs.defaultReciter}</strong>. Tap a star to set a default, or Play to listen now.
        </p>
      )}

      <p className="text-[11px] text-muted-foreground mb-3">Showing {visible.length} of {filtered.length} matching reciters.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {visible.map((r) => {
          const isDefault = prefs.defaultReciter === r.id
          const surahLevel = r.level === 'surah' || (r.source !== 'everyayah' && r.source !== undefined)
          return (
            <Card key={r.id} className={cn('rounded-2xl transition-all', isDefault ? 'border-primary' : 'hover:shadow-md')}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{r.name}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <Badge variant="outline" className="text-[10px]">{r.style || 'Murattal'}</Badge>
                      <Badge variant="outline" className="text-[10px]">{r.riwayah || 'Hafs'}</Badge>
                      <Badge variant="outline" className="text-[10px]">{r.custom ? (r.source === 'podcast' ? 'Podcast' : 'Admin-added') : r.source === 'everyayah' ? 'Ayah-level' : 'Full surah'}</Badge>
                      {r.surahCount ? <Badge variant="outline" className="text-[10px]">{r.surahCount} surahs</Badge> : <Badge variant="outline" className="text-[10px]">Full Qur'an</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {user && (
                      <button
                        className={cn('h-8 w-8 rounded-full text-xs', (favorites.data?.favorites ?? []).includes(r.id) ? 'bg-rose-500/15 text-rose-500' : 'border text-muted-foreground')}
                        onClick={async () => {
                          const fav = !(favorites.data?.favorites ?? []).includes(r.id)
                          if (!fav && !user) { toast('Sign in to save favourites'); return }
                          try {
                            await apiPost('/audio/favorites', { reciterId: r.id, favorite: fav })
                            favorites.refetch()
                            toast.success(fav ? 'Added to favourites' : 'Removed from favourites')
                          } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
                        }}
                        aria-label={(favorites.data?.favorites ?? []).includes(r.id) ? `Remove ${r.name} from favourites` : `Add ${r.name} to favourites`}
                        title="Favourite reciter"
                      >
                        ♥
                      </button>
                    )}
                    <button
                      className={cn('h-8 w-8 rounded-full text-xs', isDefault ? 'bg-primary text-primary-foreground' : 'border text-muted-foreground')}
                      onClick={() => { void savePrefs({ defaultReciter: r.id }); player.setReciter(r.id, r.name); toast.success(`${r.name} is now your default reciter`) }}
                      aria-label={isDefault ? `${r.name} is your default` : `Set ${r.name} as default`}
                      title={isDefault ? 'Default reciter' : 'Set as default'}
                    >
                      {isDefault ? '✓' : '☆'}
                    </button>
                  </div>
                </div>
                {r.mushaf && <p className="text-[10px] text-muted-foreground mt-2 line-clamp-1">{r.mushaf}</p>}
                {r.custom && r.tracks?.length ? (
                  <div className="mt-2.5 max-h-40 overflow-y-auto space-y-1 rounded-lg border bg-muted/30 p-1.5">
                    {r.tracks.filter((t) => t.url).slice(0, 30).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          player.setReciter(r.id, r.name)
                          player.playTracks([{ surahId: t.surahId || 112, ayahNumber: t.ayahNumber || 1, label: t.title, url: t.url || undefined }], 0, { reciter: r.id, reciterName: r.name })
                          toast.success(`Playing ${t.title}`)
                        }}
                        className="w-full flex items-center justify-between gap-2 text-left text-[11px] rounded-md px-2 py-1 hover:bg-background transition-colors"
                      >
                        <span className="truncate">▶ {t.title}</span>
                        {t.surahId && <span className="text-[10px] text-muted-foreground shrink-0">{t.surahId}{t.ayahNumber ? `:${t.ayahNumber}` : ''}</span>}
                      </button>
                    ))}
                    {r.tracks.length > 30 && <p className="text-[10px] text-muted-foreground px-2">+{r.tracks.length - 30} more recitations</p>}
                  </div>
                ) : null}
                <div className="flex gap-2 mt-3">
                  <Button size="sm" className="flex-1" onClick={() => playSurah(r)}>▶ Play selected surah</Button>
                  <Button size="sm" variant="outline" onClick={() => playSample(r)}>Sample</Button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2.5 line-clamp-2">
                  {r.attribution || 'Audio streamed with attribution preserved.'}
                  {surahLevel && r.source !== 'everyayah' ? ' · Surah-level audio (no per-ayah sync).' : ''}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {filtered.length > visible.length && (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={() => setShowCount((c) => c + 60)}>Show more ({filtered.length - visible.length} remaining)</Button>
        </div>
      )}

      <div className="mt-5 text-xs text-muted-foreground bg-muted/50 rounded-xl p-4 leading-relaxed">
        <strong>Compliance note.</strong> {data?.sourceNotice} Download of third-party audio is intentionally unavailable until each provider&apos;s terms permit offline storage.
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
