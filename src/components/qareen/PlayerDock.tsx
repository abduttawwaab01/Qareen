'use client'

// Qareen persistent player dock — works across all screens, Media Session aware.
import { useEffect, useState } from 'react'
import { useSession, usePlayer, audioUrlFor } from './store'
import { Slider } from '@/components/ui/slider'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

const SPEEDS = [0.75, 1, 1.25, 1.5]

export default function PlayerDock() {
  const p = usePlayer()
  const { reciters, savePrefs } = useSession()
  const [expanded, setExpanded] = useState(false)
  const track = p.queue[p.index]
  const [repeats, setRepeats] = useState(3)
  const [sleepMin, setSleepMin] = useState(15)

  // keep MediaSession playbackState fresh
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = p.playing ? 'playing' : 'paused'
    }
  }, [p.playing])

  if (!track) return null
  const pct = p.duration ? (p.position / p.duration) * 100 : 0

  return (
    <div className="fixed left-0 right-0 z-40 pointer-events-none bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] lg:bottom-4">
      <div className="mx-auto max-w-2xl px-3">
        <div className="pointer-events-auto rounded-2xl border bg-card/95 backdrop-blur shadow-lg">
          {/* progress hairline */}
          <div className="h-1 rounded-t-2xl overflow-hidden bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex items-center gap-2.5 px-3 py-2">
            {/* play/pause */}
            <Button size="icon" className="h-10 w-10 rounded-full shrink-0" onClick={p.toggle} aria-label={p.playing ? 'Pause recitation' : 'Play recitation'}>
              {p.loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/40 border-t-primary-foreground" /> : p.playing ? '❚❚' : '▶'}
            </Button>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{track.label}</div>
              <div className="text-[11px] text-muted-foreground truncate">
                {p.reciterName}
                {p.repeatMode === 'ayah' && p.ayahRepeatTarget > 1 ? ` · repeating ${p.ayahRepeatLeft}/${p.ayahRepeatTarget}` : ''}
                {p.sleepUntil ? ' · sleep timer on' : ''}
                {p.notice ? ` · ${p.notice}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <Button size="icon" variant="ghost" className="h-9 w-9" onClick={p.prev} aria-label="Previous ayah">⏮</Button>
              <Button size="icon" variant="ghost" className="h-9 w-9" onClick={p.next} aria-label="Next ayah">⏭</Button>
              <Button size="icon" variant="ghost" className="h-9 w-9 text-muted-foreground hover:text-foreground" onClick={() => p.stop()} aria-label="Stop and close player" title="Close player">✕</Button>
              <Sheet open={expanded} onOpenChange={setExpanded}>
                <SheetTrigger asChild>
                  <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Player settings">⋯</Button>
                </SheetTrigger>
                <SheetContent side="bottom" className="rounded-t-3xl h-auto">
                  <SheetHeader><SheetTitle className="text-base">Recitation settings</SheetTitle></SheetHeader>
                  <div className="px-4 pb-10 space-y-5">
                    <div>
                      <div className="text-xs font-medium mb-2">Reciter</div>
                      <Select
                        value={p.reciter}
                        onValueChange={(id) => {
                          const r = reciters.find((x) => x.id === id)
                          p.setReciter(id, r?.name ?? id)
                          void savePrefs({ defaultReciter: id })
                          // restart current track with new reciter
                          const t = p.queue[p.index]
                          if (t) p.playTracks(p.queue, p.index, { reciter: id, reciterName: r?.name })
                        }}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent className="max-h-72">
                          {reciters.map((r) => (
                            <SelectItem key={r.id} value={r.id}>
                              {r.name} · {r.style || 'Murattal'}{r.source && r.source !== 'everyayah' ? ` · ${r.source}` : ''}{r.level === 'surah' ? ' (surah audio)' : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <div className="text-xs font-medium mb-2">Speed · {p.speed}×</div>
                      <div className="flex gap-2">
                        {SPEEDS.map((s) => (
                          <Button key={s} size="sm" variant={p.speed === s ? 'default' : 'outline'} onClick={() => p.setSpeed(s)}>{s}×</Button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium mb-2">Repeat</div>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant={p.repeatMode === 'off' ? 'default' : 'outline'} onClick={() => p.setRepeat('off')}>Off</Button>
                        <input type="number" min={1} max={30} value={repeats} onChange={(e) => setRepeats(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} className="w-14 h-8 rounded-md border bg-background text-center text-sm" aria-label="Repeat count" />
                        <Button size="sm" variant={p.repeatMode === 'ayah' ? 'default' : 'outline'} onClick={() => p.setRepeat('ayah', repeats)}>Repeat ayah {repeats}×</Button>
                        <Button size="sm" variant={p.repeatMode === 'queue' ? 'default' : 'outline'} onClick={() => p.setRepeat('queue', repeats)}>Loop queue</Button>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium mb-2">Sleep timer</div>
                      <div className="flex gap-2">
                        <Button size="sm" variant={p.sleepMinutes === 0 ? 'default' : 'outline'} onClick={() => p.setSleep(0)}>Off</Button>
                        {[10, 15, 30, 45].map((m) => (
                          <Button key={m} size="sm" variant={p.sleepMinutes === m ? 'default' : 'outline'} onClick={() => { setSleepMin(m); p.setSleep(m) }}>{m}m</Button>
                        ))}
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Audio is streamed from EveryAyah, QuranCentral, and MP3Quran. Attribution is preserved per reciter. Surah-level sources play full-surah audio (no per-ayah sync).
                    </p>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
