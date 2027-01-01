'use client'

// Surah reader — verified Uthmani text, per-ayah actions, persistent audio sync,
// bookmarks/notes, reader settings, tafsir panel, distraction-free mode.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from '../router'
import { apiGet, apiPost, apiPatch, useApiData } from '../api'
import { useSession, usePlayer, audioUrlFor, type Track } from '../store'
import { Arabic, BismillahHeader, Spinner, copyAyahToClipboard, useFocusRef } from '../ui'
import {
  TajweedAyahText, RulesChipsRow, TajweedRuleDetailBody, TajweedLegendBody, TajweedWordBody,
  useTajweedMarkup, ayahSegments, segmentsToWords, mapWordsToWbwIndices, type TajweedWord,
} from '../TajweedReader'
import { TAJWEED_RULES, TAJWEED_RULE_LIST, rulesInSegments, type TajweedRule } from '@/lib/tajweed-markup'
import { alignedTokens, loadWbwData, wordDetail, playWordAudio, stopWordAudio, type WbwData } from '../wbw'
import { setPendingImage, setPendingVerse } from '../pendingShare'
import { renderAyahShareCard, shareAyahAsImage } from '../shareCard'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { quranAyahText, quranDisplayAyahText, quranDisplayText, quranDisplayWords } from '@/lib/arabic'
import { formatReadingTime } from '@/lib/reading-progress'

type Ayah = {
  number: number; globalNumber: number; juz: number; page: number; hizbQuarter: number; manzil: number
  sajda: boolean; bismillahSplit: boolean
  uthmani: string; translation: string | null; transliteration: string | null
  bookmarked: boolean; note: string | null
}
type SurahData = {
  surah: { id: number; nameArabic: string; nameEnglish: string; nameTranslation: string; revelationType: string; ayahCount: number; pageStart: number }
  ayat: Ayah[]
  focus: number | null
}

const FONTS = [
  { key: 'scheherazade', label: 'Scheherazade New' },
  { key: 'amiri', label: 'Amiri' },
  { key: 'amiri-quran', label: 'Amiri Quran' },
]

type SurahProgressMeta = { lastAyah: number; secondsSpent: number; completed: boolean; completedAt: string | null }

/** Isolated live reading-time readout (ticks without re-rendering the whole surah). */
function ReadingStatus({ activeAyah, progressMeta, tracker }: {
  activeAyah: number | null
  progressMeta: SurahProgressMeta | null
  tracker: { current: { pendingMs: number } }
}) {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((v) => (v + 1) % 1_000_000), 1000)
    return () => window.clearInterval(id)
  }, [])
  const pendingSeconds = Math.floor(tracker.current.pendingMs / 1000)
  if (!activeAyah && !progressMeta) return null
  return (
    <>
      {activeAyah ? ` · reading ayah ${activeAyah}` : ''}
      {progressMeta ? ` · last read ayah ${progressMeta.lastAyah} · ${formatReadingTime(progressMeta.secondsSpent + pendingSeconds)}${progressMeta.completed ? ' · completed ✓' : ''}` : ''}
    </>
  )
}

type TajSheetState =
  | { type: 'rule'; rule: TajweedRule; count?: number }
  | { type: 'legend' }
  | { type: 'word'; word: TajweedWord }

export default function Reader({ surahId, focusAyah }: { surahId: number; focusAyah?: number }) {
  const { navigate } = useRouter()
  const { user, prefs, savePrefs } = useSession()
  const player = usePlayer()
  const { data, loading, error, refetch } = useApiData<SurahData>(`/quran/surah/${surahId}`)
  const locations = useApiData<{ juz: { id: number; surahId: number; ayahNumber: number; page: number | null }[]; rub: { id: number; surahId: number; ayahNumber: number; page: number | null }[]; manzil: { id: number; surahId: number; ayahNumber: number; page: number | null }[] }>('/quran/locations')
  const [tafsirFor, setTafsirFor] = useState<Ayah | null>(null)
  const [tafsir, setTafsir] = useState<{ text: string | null; note?: string; attribution?: string } | null>(null)
  const [tafsirLoading, setTafsirLoading] = useState(false)
  const [noteFor, setNoteFor] = useState<Ayah | null>(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [navigateOpen, setNavigateOpen] = useState(false)
  const [navMode, setNavMode] = useState<'juz' | 'rub' | 'manzil'>('juz')
  const [rangeOpen, setRangeOpen] = useState(false)
  const [rangeFrom, setRangeFrom] = useState('1')
  const [rangeTo, setRangeTo] = useState('1')
  const [zen, setZen] = useState(false)
  const [repetition, setRepetition] = useState(3)
  const lastPosSaved = useRef(0)
  const [restoreKey, setRestoreKey] = useState<string | null>(null)
  const initToken = useRef(0)
  const latestPosRequest = useRef(0)
  const writeQueue = useRef<Promise<void>>(Promise.resolve())
  const [activeAyah, setActiveAyah] = useState<number | null>(null)
  const [showTopArrow, setShowTopArrow] = useState(false)
  const [showBottomArrow, setShowBottomArrow] = useState(false)
  const [progressMeta, setProgressMeta] = useState<SurahProgressMeta | null>(null)
  const tracker = useRef({
    seen: new Set<number>(),
    sentSeen: new Set<number>(),
    pendingMs: 0,
    lastTick: Date.now(),
    lastActivity: Date.now(),
    currentAyah: 1,
    sending: false,
  })

  // tajweed: surah markup, global pref + per-verse toggles + info sheet
  const taj = useTajweedMarkup(surahId)
  const [verseTaj, setVerseTaj] = useState<Set<number>>(() => new Set())
  const [tajSheet, setTajSheet] = useState<TajSheetState | null>(null)
  const [shareFor, setShareFor] = useState<Ayah | null>(null)
  const [meaningFor, setMeaningFor] = useState<Ayah | null>(null)
  const [meaningWordIndex, setMeaningWordIndex] = useState<number | null>(null)
  const [wbw, setWbw] = useState<WbwData | null>(null)
  const [playingWordIndex, setPlayingWordIndex] = useState<number | null>(null)
  const wbwRequested = useRef(false)
  const tajHintShown = useRef(false)

  function speakArabic(text: string) {
    try {
      if (!('speechSynthesis' in window)) { toast.error('Voice pronunciation is not supported on this device/browser.'); return }
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'ar-SA'
      u.rate = 0.85
      const voices = window.speechSynthesis.getVoices()
      const ar = voices.find((v) => v.lang.toLowerCase().startsWith('ar'))
      if (ar) u.voice = ar
      window.speechSynthesis.speak(u)
    } catch { toast.error('Could not play pronunciation') }
  }

  // Word-by-word meanings and real per-word audio load once, lazily.
  useEffect(() => {
    if (!meaningFor || wbwRequested.current) return
    wbwRequested.current = true
    loadWbwData()
      .then(setWbw)
      .catch(() => toast.error('Word meanings could not be loaded right now.'))
  }, [meaningFor])

  function playWordVoice(url: string, index: number) {
    playWordAudio(url, (state) => {
      if (state === 'playing') setPlayingWordIndex(index)
      else {
        setPlayingWordIndex(null)
        if (state === 'error') toast.error('This word voice could not be played.')
      }
    })
  }

  // Any word on the page opens its complete breakdown (tajweed first, then
  // meaning, pronunciation & verified word voice) — no translation toggle needed.
  function openWordBreakdown(ayah: Ayah, index: number) {
    stopWordAudio()
    setPlayingWordIndex(null)
    setMeaningWordIndex(index)
    setMeaningFor(ayah)
  }

  // focus + restore saved per-surah position (instant jump so restoring never
  // marks intermediate ayat as seen)
  const focusRefCb = useCallback((el: HTMLDivElement | null) => {
    if (el) el.scrollIntoView({ block: 'center' })
  }, [])
  const [focusedAyah, setFocusedAyah] = useState<number | null>(null)

  const loaded = !!data && data.surah.id === surahId
  const loadedAyahCount = loaded ? data!.surah.ayahCount : 0
  const userId = user?.id ?? null
  const progressKey = loaded ? `${surahId}:${userId ?? 'guest'}:${loadedAyahCount}` : ''
  const progressReady = loaded && restoreKey === progressKey

  /** Serialize progress writes so position updates and time/seen flushes never race. */
  function queueWrite<T>(task: () => Promise<T>): Promise<T> {
    const run = writeQueue.current.then(task, task)
    writeQueue.current = run.then(() => undefined, () => undefined)
    return run
  }

  // Initialize a fresh tracker for this surah and restore saved progress. A
  // refetch of the same surah (bookmarks/notes) keeps the live tracker intact.
  useEffect(() => {
    if (!loaded || !data) return
    const requestId = ++initToken.current
    const tr = {
      seen: new Set<number>(),
      sentSeen: new Set<number>(),
      pendingMs: 0,
      lastTick: Date.now(),
      lastActivity: Date.now(),
      currentAyah: 1,
      sending: false,
    }
    tracker.current = tr
    const requested = focusAyah && focusAyah >= 1 && focusAyah <= data.surah.ayahCount ? focusAyah : null
    tr.currentAyah = requested ?? 1
    lastPosSaved.current = 0
    latestPosRequest.current += 1
    setActiveAyah(null)
    setFocusedAyah(requested)
    setProgressMeta(null)
    const key = `${surahId}:${userId ?? 'guest'}:${data.surah.ayahCount}`
    if (!userId) {
      setRestoreKey(key)
      return
    }
    setRestoreKey(null)
    let alive = true
    apiGet<{ surah: { lastAyah: number; seenAyahs: number[]; secondsSpent: number; completed: boolean; completedAt: string | null } | null }>(`/progress/reading?surahId=${surahId}`)
      .then((res) => {
        if (!alive || initToken.current !== requestId) return
        const p = res.surah
        if (p) {
          const savedSeen = new Set<number>()
          for (const n of p.seenAyahs ?? []) {
            if (Number.isInteger(n) && n >= 1 && n <= data.surah.ayahCount) savedSeen.add(n)
          }
          tr.seen = new Set<number>([...tr.seen, ...savedSeen])
          tr.sentSeen = new Set<number>(savedSeen)
          tr.currentAyah = p.lastAyah
          setProgressMeta({ lastAyah: p.lastAyah, secondsSpent: p.secondsSpent, completed: p.completed, completedAt: p.completedAt })
          if (!requested && p.lastAyah > 1 && p.lastAyah <= data.surah.ayahCount) setFocusedAyah(p.lastAyah)
        }
        setRestoreKey(key)
      })
      .catch(() => {
        if (alive && initToken.current === requestId) {
          // Do not let a failed restore overwrite a known saved position with ayah 1.
          if (!requested) lastPosSaved.current = 1
          setRestoreKey(key)
        }
      })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, surahId, loadedAyahCount, userId, focusAyah])

  // Track the ayah actually visible in the reading area and remember every
  // ayah the reader has viewed (used for completion and daily ledger).
  useEffect(() => {
    if (!progressReady) return
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-ayah]'))
    if (!nodes.length) return
    const tr = tracker.current
    const visible = new Map<number, number>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement
        const n = Number(el.dataset.ayah)
        if (!Number.isInteger(n)) continue
        if (entry.isIntersecting) {
          visible.set(n, entry.intersectionRatio)
          tr.seen.add(n)
        } else {
          visible.delete(n)
        }
      }
      if (visible.size) {
        const best = [...visible.entries()].sort((a, b) => b[1] - a[1])[0][0]
        tr.currentAyah = best
        setActiveAyah(best)
      }
    }, { root: null, rootMargin: '-18% 0px -38% 0px', threshold: [0, 0.2, 0.5, 0.8, 1] })
    nodes.forEach((n) => observer.observe(n))
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressReady, progressKey])

  // Save the visible ayah as the last-read position (debounced).
  useEffect(() => {
    const requestId = ++latestPosRequest.current
    if (!progressReady || !userId || !activeAyah || activeAyah < 1 || activeAyah > loadedAyahCount) return
    if (activeAyah === lastPosSaved.current) return
    const target = activeAyah
    const timer = window.setTimeout(async () => {
      lastPosSaved.current = target
      try {
        const res = await queueWrite(() => apiPost<{ surah: { lastAyah: number; secondsSpent: number; completed: boolean; completedAt: string | null } }>('/progress/reading', { surahId, ayahNumber: target }))
        if (latestPosRequest.current !== requestId) return
        if (res?.surah) setProgressMeta({ lastAyah: res.surah.lastAyah, secondsSpent: res.surah.secondsSpent, completed: res.surah.completed, completedAt: res.surah.completedAt })
      } catch {
        if (latestPosRequest.current === requestId && lastPosSaved.current === target) lastPosSaved.current = 0
      }
    }, 700)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressReady, progressKey, userId, activeAyah, surahId, loadedAyahCount])

  // Active reading time: only while the tab is visible and the user has
  // interacted recently. Flushes as real seconds and completes surahs whose
  // every ayah has actually been seen.
  useEffect(() => {
    if (!progressReady || !userId) return
    const tr = tracker.current
    const touch = () => { tr.lastActivity = Date.now() }
    const events: (keyof WindowEventMap)[] = ['scroll', 'pointerdown', 'keydown', 'touchstart']
    events.forEach((event) => window.addEventListener(event, touch, { passive: true }))

    async function flush(beacon = false) {
      const seconds = Math.floor(tr.pendingMs / 1000)
      const allSeen = [...tr.seen]
      const newSeen = allSeen.filter((n) => !tr.sentSeen.has(n))
      if (seconds <= 0 && newSeen.length === 0) return
      const payload = {
        surahId,
        elapsedSeconds: seconds,
        seenAyahs: allSeen,
        ayahRead: newSeen.length,
      }
      const sentMs = seconds * 1000
      if (beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const sent = navigator.sendBeacon('/api/progress/reading', new Blob([JSON.stringify(payload)], { type: 'application/json' }))
        if (!sent) return
        if (sentMs > 0) tr.pendingMs = Math.max(0, tr.pendingMs - sentMs)
        newSeen.forEach((n) => tr.sentSeen.add(n))
        return
      }
      if (tr.sending) return
      tr.sending = true
      try {
        const res = await queueWrite(() => apiPatch<{ newlyUnlocked?: { title: string; detail: string; xp: number }[]; surah?: { lastAyah: number; secondsSpent: number; completed: boolean; completedAt: string | null } }>('/progress/reading', payload))
        if (sentMs > 0) tr.pendingMs = Math.max(0, tr.pendingMs - sentMs)
        if (tracker.current !== tr) return
        newSeen.forEach((n) => tr.sentSeen.add(n))
        if (res.surah) setProgressMeta({ lastAyah: res.surah.lastAyah, secondsSpent: res.surah.secondsSpent, completed: res.surah.completed, completedAt: res.surah.completedAt })
        const unlocked = res.newlyUnlocked ?? []
        if (unlocked.length) {
          toast.success(`✨ ${unlocked[0].title} — in-app reading reward`, {
            description: `${unlocked[0].detail} (+${unlocked[0].xp} XP, in-app only)`,
          })
        }
      } catch {
        // Leave pendingMs untouched so the next flush retries exactly the same seconds.
      } finally {
        tr.sending = false
      }
    }

    tr.lastTick = Date.now()
    tr.lastActivity = Date.now()
    let lastFlush = Date.now()
    const interval = window.setInterval(() => {
      const now = Date.now()
      const delta = Math.min(5000, Math.max(0, now - tr.lastTick))
      tr.lastTick = now
      const engaged = document.visibilityState === 'visible' && now - tr.lastActivity < 120_000
      if (engaged) {
        tr.pendingMs += delta
      }
      if (now - lastFlush >= 15000) {
        lastFlush = now
        void flush(false)
      }
    }, 1000)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flush(true)
      } else {
        tr.lastTick = Date.now()
        tr.lastActivity = Date.now()
      }
    }
    const onPageHide = () => { void flush(true) }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)

    return () => {
      window.clearInterval(interval)
      events.forEach((event) => window.removeEventListener(event, touch))
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      void flush(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressReady, progressKey, surahId, userId])

  // Scroll-responsive top/bottom jump arrows.
  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const y = window.scrollY || document.documentElement.scrollTop
      const max = document.documentElement.scrollHeight - window.innerHeight
      setShowTopArrow(y > 320)
      setShowBottomArrow(max > 320 && y < max - 320)
    }
    const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [data, surahId])

  // current audio focus highlight
  const currentTrack = player.queue[player.index]

  const tracksForSurah = useMemo<Track[]>(() => {
    if (!data) return []
    return data.ayat.map((a) => ({ surahId: data.surah.id, ayahNumber: a.number, label: `${data.surah.nameEnglish} ${data.surah.id}:${a.number}` }))
  }, [data])

  function playFrom(ayahNumber: number) {
    const startIdx = Math.max(0, tracksForSurah.findIndex((t) => t.ayahNumber === ayahNumber))
    if (prefs.recitationMode === 'ayah') {
      player.playTracks([tracksForSurah[startIdx]], 0)
    } else {
      player.playTracks(tracksForSurah.slice(startIdx), 0)
    }
  }

  function playRange(from: number, to: number, loop = false) {
    const a = Math.max(1, Math.min(from, to))
    const b = Math.min(data?.surah.ayahCount ?? a, Math.max(from, to))
    const tracks = tracksForSurah.filter((t) => t.ayahNumber >= a && t.ayahNumber <= b)
    if (!tracks.length) return
    player.playTracks(tracks, 0)
    if (loop) player.setRepeat('queue', 1)
    setRangeOpen(false)
  }

  function jumpToLocation(at: { surahId: number; ayahNumber: number }) {
    setNavigateOpen(false)
    navigate(`/quran/${at.surahId}?ayah=${at.ayahNumber}`)
  }

  async function toggleBookmark(a: Ayah) {
    if (!user) {
      toast('Sign in to save bookmarks', { description: 'It only takes a moment — your place is then remembered everywhere.' })
      navigate('/auth/signin')
      return
    }
    try {
      const res = await apiPost<{ bookmarked: boolean }>('/bookmarks', { surahId, ayahNumber: a.number })
      toast.success(res.bookmarked ? 'Bookmark saved' : 'Bookmark removed')
      refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    }
  }

  async function openTafsir(a: Ayah) {
    setTafsirFor(a)
    setTafsir(null)
    setTafsirLoading(true)
    try {
      const res = await apiGet<{ text: string | null; note?: string; attribution?: string }>(`/tafsir?surah=${surahId}&ayah=${a.number}`)
      setTafsir(res)
    } catch {
      setTafsir({ text: null, note: 'Tafsir could not be fetched right now.' })
    } finally {
      setTafsirLoading(false)
    }
  }

  async function saveNote() {
    if (!noteFor) return
    if (!user) {
      toast('Sign in to keep notes', { description: 'Notes are private to your account.' })
      navigate('/auth/signin')
      return
    }
    if (!noteDraft.trim()) return
    try {
      await apiPost('/notes', { surahId, ayahNumber: noteFor.number, body: noteDraft })
      toast.success('Reflection saved')
      setNoteFor(null)
      refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    }
  }

  function shareExternal(a: Ayah) {
    const url = `${window.location.origin}/#/quran/${surahId}?ayah=${a.number}`
    const text = `${quranDisplayAyahText(a.uthmani, surahId, a.number)}\n\n— ${data?.surah.nameEnglish} ${surahId}:${a.number} · Saheeh Int'l: ${a.translation ?? ''}\n${url}`
    if (navigator.share) {
      navigator.share({ title: `Qur'an ${surahId}:${a.number}`, text }).catch(() => {})
    } else {
      void navigator.clipboard.writeText(text)
      toast.success('Ayah + link copied (with attribution)')
    }
  }

  function shareToCommunity(a: Ayah) {
    const display = quranAyahText(a.uthmani, surahId, a.number)
    setPendingVerse({
      surahId,
      surahName: data?.surah.nameEnglish ?? `Surah ${surahId}`,
      ayahNumber: a.number,
      arabic: display,
      translation: a.translation ?? '',
    })
    setShareFor(null)
    navigate('/community')
    toast('Verse attached', { description: 'Write your reflection or record your recitation, then share.' })
  }

  function toggleVerseTaj(n: number) {
    setVerseTaj((prev) => {
      const s = new Set(prev)
      if (s.has(n)) s.delete(n)
      else s.add(n)
      return s
    })
  }

  // one-time hint when tajweed colouring is switched on
  useEffect(() => {
    if (prefs.tajweed && !tajHintShown.current) {
      tajHintShown.current = true
      toast('Tajweed colouring on', { description: 'Colours follow the printed mushaf — tap any coloured word to see its rule.' })
    }
  }, [prefs.tajweed])

  if (loading) return <Spinner />
  if (error || !data) return <div className="p-6 text-destructive text-sm">{error ?? 'Not found'}</div>

  const s = data.surah
  const readerBg = zen ? prefs.readerTheme : 'ivory'
  const showChrome = !zen

  return (
    <div className={cn('pb-40 min-h-screen', readerBg === 'parchment' && 'reader-parchment', readerBg === 'night' && 'reader-night')}>
      {/* header */}
      {showChrome && (
        <div className="sticky top-14 z-20 bg-background/90 backdrop-blur border-b">
          <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => navigate('/quran')} aria-label="Back to surah index">←</Button>
            <div className="flex-1 min-w-0">
              <div className="font-medium truncate text-sm">
                {s.id}. {s.nameEnglish} <span className="text-muted-foreground">· {s.nameTranslation}</span>
              </div>
              <div className="text-[10px] text-muted-foreground">
                {s.revelationType} · {s.ayahCount} ayat · starts p.{s.pageStart}
                <ReadingStatus activeAyah={activeAyah} progressMeta={progressMeta} tracker={tracker} />
              </div>
            </div>
            <button
              onClick={() => { void savePrefs({ tajweed: !prefs.tajweed }).catch(() => {}) }}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs border transition-colors shrink-0',
                prefs.tajweed ? 'bg-primary text-primary-foreground border-primary font-medium' : 'text-muted-foreground hover:bg-muted/60',
              )}
              aria-pressed={prefs.tajweed}
              aria-label="Toggle tajweed colouring for the whole surah"
              title="Tajweed colouring"
            >
              Tajweed
            </button>
            <Button variant="outline" size="sm" onClick={() => { setNavigateOpen(true); setRangeFrom('1'); setRangeTo(String(s.ayahCount)) }} aria-label="Jump to juz, rub or manzil">Jump</Button>
            <Button variant="outline" size="sm" onClick={() => { setRangeOpen(true); setRangeFrom('1'); setRangeTo(String(s.ayahCount)) }} aria-label="Play a range of ayat">Range</Button>
            <Button variant="ghost" size="sm" onClick={() => setZen(true)} aria-label="Distraction-free reading">Focus</Button>
            <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="sm" aria-label="Reader settings">Aa</Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-80">
                <SheetHeader><SheetTitle className="text-base">Reader settings</SheetTitle></SheetHeader>
                <div className="space-y-5 px-4 pb-8">
                  <div>
                    <Label className="text-xs">Arabic font</Label>
                    <Select value={prefs.arabicFont} onValueChange={(v) => { void savePrefs({ arabicFont: v as 'scheherazade' | 'amiri' | 'amiri-quran' }).catch(() => {}) }}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {FONTS.map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Arabic size · {prefs.arabicFontSize}px</Label>
                    <Slider className="mt-2" value={[prefs.arabicFontSize]} min={22} max={56} step={2} onValueChange={(v) => { void savePrefs({ arabicFontSize: v[0] }).catch(() => {}) }} />
                  </div>
                  <div>
                    <Label className="text-xs">Line spacing · {prefs.arabicLineHeight}%</Label>
                    <Slider className="mt-2" value={[prefs.arabicLineHeight]} min={160} max={260} step={10} onValueChange={(v) => { void savePrefs({ arabicLineHeight: v[0] }).catch(() => {}) }} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Show translation</Label>
                    <Switch checked={prefs.showTranslation} onCheckedChange={(v) => { void savePrefs({ showTranslation: v }).catch(() => {}) }} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Show transliteration</Label>
                    <Switch checked={prefs.showTransliteration} onCheckedChange={(v) => { void savePrefs({ showTransliteration: v }).catch(() => {}) }} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Tajweed colouring</Label>
                    <Switch checked={prefs.tajweed} onCheckedChange={(v) => { void savePrefs({ tajweed: v }).catch(() => {}) }} />
                  </div>
                  <p className="text-[10px] text-muted-foreground -mt-3">
                    Colour every letter by its recitation rule (all 6,236 ayat) and tap any word to see the rule that governs it.
                  </p>
                  <Button variant="outline" size="sm" className="w-full" onClick={() => { setSettingsOpen(false); setTajSheet({ type: 'legend' }) }}>
                    Open tajweed legend (rules &amp; colours)
                  </Button>
                  <div>
                    <Label className="text-xs">Recitation mode</Label>
                    <Select value={prefs.recitationMode} onValueChange={(v) => { void savePrefs({ recitationMode: v as 'continuous' | 'ayah' }).catch(() => {}) }}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="continuous">Continuous (whole surah)</SelectItem>
                        <SelectItem value="ayah">Ayah by ayah</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">Reading theme</Label>
                    <Select value={prefs.readerTheme} onValueChange={(v) => { void savePrefs({ readerTheme: v as 'ivory' | 'parchment' | 'night' }).catch(() => {}) }}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ivory">Ivory</SelectItem>
                        <SelectItem value="parchment">Parchment</SelectItem>
                        <SelectItem value="night">Night green</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Show word meanings in ayah details</Label>
                    <Switch checked={prefs.wordByWordEnabled} onCheckedChange={(v) => { void savePrefs({ wordByWordEnabled: v }).catch(() => {}) }} />
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Open “Meaning” on any ayah to tap each word for its verified meaning, transliteration, real word voice and tajweed rules.
                  </p>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      )}
      {zen && (
        <button onClick={() => setZen(false)} className="fixed top-3 right-3 z-30 text-xs rounded-full bg-background/80 border px-3 py-1.5" aria-label="Exit focus mode">
          Exit focus
        </button>
      )}

      {/* juz / rub / manzil navigation */}
      <Sheet open={navigateOpen} onOpenChange={setNavigateOpen}>
        <SheetContent side="bottom" className="h-[75vh] rounded-t-3xl">
          <SheetHeader><SheetTitle className="text-base">Jump by Qur&apos;an division</SheetTitle></SheetHeader>
          <div className="flex gap-1.5 px-4 py-2">
            {(['juz', 'rub', 'manzil'] as const).map((m) => (
              <button key={m} onClick={() => setNavMode(m)} className={`rounded-full px-3 py-1.5 text-xs capitalize ${navMode===m ? 'bg-primary text-primary-foreground' : 'border'}`}>{m}</button>
            ))}
          </div>
          <div className="px-4 pb-8 overflow-y-auto space-y-1.5">
            {(locations.data?.[navMode] ?? []).map((at) => (
              <button key={at.id} onClick={() => jumpToLocation(at)} className="w-full rounded-xl border px-3 py-2.5 text-left text-sm hover:bg-accent/60">
                <span className="font-medium">{navMode === 'juz' ? 'Juz' : navMode === 'rub' ? 'Rubʿ / hizb-quarter' : 'Manzil'} {at.id}</span>
                <span className="text-xs text-muted-foreground ml-2">→ {at.surahId}:{at.ayahNumber}{at.page ? ` · p.${at.page}` : ''}</span>
              </button>
            ))}
            {locations.loading && <Spinner />}
          </div>
        </SheetContent>
      </Sheet>

      {/* play a custom range with optional loop */}
      <Sheet open={rangeOpen} onOpenChange={setRangeOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl">
          <SheetHeader><SheetTitle className="text-base">Play a range · {s.nameEnglish}</SheetTitle></SheetHeader>
          <div className="px-4 pb-8 space-y-3">
            <p className="text-xs text-muted-foreground">Choose the ayat to play from this surah. The player will queue only this range.</p>
            <div className="flex items-center gap-2">
              <Label className="text-xs flex-1">From <Input type="number" min={1} max={s.ayahCount} value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} /></Label>
              <Label className="text-xs flex-1">To <Input type="number" min={1} max={s.ayahCount} value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} /></Label>
            </div>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => playRange(Number(rangeFrom), Number(rangeTo))}>▶ Play range</Button>
              <Button variant="outline" className="flex-1" onClick={() => playRange(Number(rangeFrom), Number(rangeTo), true)}>↻ Loop range</Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <div className={cn('max-w-3xl mx-auto px-4', zen && 'pt-12')}>
        {/* surah heading */}
        <div className="text-center pt-6 pb-2">
          <div className="inline-block rounded-2xl border border-primary/25 bg-card px-8 py-4">
            <div dir="rtl" className="font-scheherazade text-2xl text-primary">{s.nameArabic}</div>
            <div className="text-sm mt-1 font-medium">{s.nameEnglish}</div>
            <div className="text-xs text-muted-foreground">{s.nameTranslation} · {s.revelationType}</div>
          </div>
        </div>
        {s.id !== 1 && s.id !== 9 && <BismillahHeader />}

        {/* global tajweed banner: one legend entry point for the whole surah */}
        {prefs.tajweed && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gold/40 bg-gold/[0.05] px-3 py-2 mb-2">
            <span className="text-xs text-muted-foreground">
              Tajweed colouring is on — tap any coloured word for its rule and explanation; open “Meaning” to tap every word for voice pronunciation and rules.
            </span>
            <button
              onClick={() => setTajSheet({ type: 'legend' })}
              className="rounded-full border border-dashed px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted/60 transition-colors"
            >
              All rules &amp; colours
            </button>
          </div>
        )}

        {/* ayat */}
        <div className="space-y-3 mt-2">
          {data.ayat.map((a) => {
            const isPlaying = currentTrack && currentTrack.surahId === surahId && currentTrack.ayahNumber === a.number
            const displayText = quranAyahText(a.uthmani, surahId, a.number)
            const tajOn = prefs.tajweed || verseTaj.has(a.number)
            const tajSegs = tajOn ? ayahSegments(taj.markup, surahId, a.number, a.bismillahSplit) : null
            return (
              <div
                key={a.number}
                ref={focusedAyah === a.number ? focusRefCb : undefined}
                className={cn(
                  'rounded-2xl border transition-colors',
                  isPlaying ? 'border-primary bg-accent/60 animate-pulse-none' : 'border-border/60 bg-card',
                )}
                data-ayah={a.number}
              >
                <div className="p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2">
                      <span className={cn('h-7 w-7 rounded-full border text-[11px] flex items-center justify-center', isPlaying ? 'bg-primary text-primary-foreground border-primary' : 'border-gold/60 text-gold-foreground text-gold')}>
                        {a.number}
                      </span>
                      {a.sajda && <Badge className="bg-[var(--gold-solid)] text-white text-[10px]">Sajda</Badge>}
                      <span className="text-[10px] text-muted-foreground">Juz {a.juz} · p.{a.page}</span>
                    </div>
                    <div className="flex items-center gap-0.5 flex-wrap justify-end max-w-[70%]">
                      <IconBtn label={`Play from ayah ${a.number}`} onClick={() => playFrom(a.number)}>▶</IconBtn>
                      <IconBtn label={`Bookmark ayah ${a.number}`} active={a.bookmarked} onClick={() => toggleBookmark(a)}>{a.bookmarked ? '★' : '☆'}</IconBtn>
                      <IconBtn label={`Note on ayah ${a.number}`} active={!!a.note} onClick={() => { setNoteFor(a); setNoteDraft(a.note ?? '') }}>✎</IconBtn>
                      <IconBtn label={`Meaning and tajweed rules for ayah ${a.number}`} onClick={() => setMeaningFor(a)}>ℹ</IconBtn>
                      <IconBtn label={`Tafsir of ayah ${a.number}`} onClick={() => openTafsir(a)}>ت</IconBtn>
                      <button
                        onClick={() => toggleVerseTaj(a.number)}
                        aria-label={`Tajweed colouring for ayah ${a.number}`}
                        aria-pressed={verseTaj.has(a.number)}
                        title="Tajweed colouring for this ayah"
                        className={cn(
                          'h-8 w-8 rounded-full flex items-center justify-center transition-colors',
                          verseTaj.has(a.number) ? 'bg-primary text-primary-foreground' : 'hover:bg-accent text-muted-foreground',
                        )}
                      >
                        <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ background: verseTaj.has(a.number) ? 'currentColor' : 'var(--tj-g)' }} />
                      </button>
                      <IconBtn label={`Quiz this ayah ${a.number}`} onClick={() => navigate(`/quiz?surah=${surahId}&ayah=${a.number}&type=mixed`)}>✓</IconBtn>
                      <IconBtn label={`Share ayah ${a.number}`} onClick={() => setShareFor(a)}>↗</IconBtn>
                    </div>
                  </div>
                  <div className="text-right">
                    <TajweedAyahText
                      markup={tajOn ? taj.markup : null}
                      ayahNumber={a.number}
                      bismillahSplit={a.bismillahSplit}
                      fallbackText={displayText}
                      onWordTap={(_w, index) => openWordBreakdown(a, index)}
                    />
                  </div>
                  {tajOn && !prefs.tajweed && tajSegs && (
                    <>
                      <RulesChipsRow
                        segs={tajSegs}
                        onPick={(rule) => setTajSheet({ type: 'rule', rule, count: rulesInSegments(tajSegs).find((r) => r.rule === rule)?.count })}
                        onLegend={() => setTajSheet({ type: 'legend' })}
                      />
                      <p className="mt-1 text-[10px] text-muted-foreground">Tap any word for its tajweed, meaning &amp; voice · this ayah only</p>
                    </>
                  )}
                  {prefs.showTransliteration && a.transliteration && (
                    <p className="mt-3 text-xs italic text-muted-foreground leading-relaxed">{a.transliteration}</p>
                  )}
                  {prefs.showTranslation && a.translation && (
                    <button type="button" className="mt-3 w-full text-left text-sm text-muted-foreground leading-relaxed border-t pt-3 hover:text-foreground/80" onClick={() => setMeaningFor(a)} aria-label={`Show meaning and tajweed rules for ayah ${a.number}`}>
                      <span className="text-[10px] uppercase tracking-wide text-gold mr-1.5">Saheeh Int&apos;l</span>
                      {a.translation}
                    </button>
                  )}
                  {a.note && (
                    <p className="mt-3 text-xs bg-accent/50 rounded-lg p-2.5">
                      <span className="font-medium">Your note: </span>{a.note}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* prev / next surah */}
        <div className="flex justify-between mt-6 mb-10">
          <Button variant="outline" size="sm" disabled={s.id <= 1} onClick={() => navigate(`/quran/${s.id - 1}`)}>← {s.id > 1 ? s.id - 1 : ''}</Button>
          <Button variant="outline" size="sm" disabled={s.id >= 114} onClick={() => navigate(`/quran/${s.id + 1}`)}>{s.id < 114 ? s.id + 1 : ''} →</Button>
        </div>
      </div>

      {/* floating repeat control (authed: also add to hifz) */}
      <div className="fixed bottom-36 sm:bottom-24 right-4 z-30 flex flex-col gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" className="rounded-full shadow-md bg-background" aria-label="Repeat settings">⟳ Repeat</Button>
          </DialogTrigger>
          <DialogContent className="max-w-xs rounded-2xl">
            <DialogHeader><DialogTitle className="text-base">Repeat ayah</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div>
                <Label className="text-xs">Repetitions · {repetition}×</Label>
                <Slider className="mt-2" value={[repetition]} min={1} max={20} step={1} onValueChange={(v) => setRepetition(v[0])} />
              </div>
              <Button
                className="w-full"
                onClick={() => {
                  const start = focusAyah ?? 1
                  const t = tracksForSurah.find((x) => x.ayahNumber === start) ?? tracksForSurah[0]
                  player.setRepeat('ayah', repetition)
                  player.playTracks([t], 0)
                  toast.success(`Repeating ${s.id}:${start} ${repetition}×`)
                }}
              >
                Repeat current ayah
              </Button>
              <Button
                className="w-full"
                variant="outline"
                onClick={() => {
                  if (!user) { toast('Sign in to track this passage in Hifz'); navigate('/auth/signin'); return }
                  const from = focusAyah ?? 1
                  const to = Math.min(s.ayahCount, from + 2)
                  apiPost('/hifz/passages', { surahId: s.id, fromAyah: from, toAyah: to }).then(() => {
                    toast.success(`Added ${s.id}:${from}–${to} as ${to - from + 1} one-ayah Hifz sessions`)
                  }).catch((e) => toast.error(e.message))
                }}
              >
                Add 3 ayat to Hifz (one per session)
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* tafsir sheet */}
      <Sheet open={!!tafsirFor} onOpenChange={(o) => !o && setTafsirFor(null)}>
        <SheetContent side="bottom" className="h-[70vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader>
            <SheetTitle className="text-base">
              Tafsir · {tafsirFor ? `${s.nameEnglish} ${surahId}:${tafsirFor.number}` : ''}
            </SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-10 space-y-4">
            {tafsirFor && (
              <div className="rounded-xl bg-accent/40 p-4 text-right">
                <Arabic text={quranDisplayAyahText(tafsirFor.uthmani, surahId, tafsirFor.number)} size={Math.min(28, prefs.arabicFontSize)} />
              </div>
            )}
            {tafsirLoading ? (
              <Spinner />
            ) : (
              <>
                {tafsir?.text && <p className="text-sm leading-relaxed whitespace-pre-line">{tafsir.text}</p>}
                {tafsir?.note && <p className="text-sm text-muted-foreground">{tafsir.note}</p>}
                <p className="text-[10px] text-muted-foreground border-t pt-3">{tafsir?.attribution}</p>
                <p className="text-[10px] text-muted-foreground">
                  Tafsir is an interpretation — clearly distinct from the Qur&apos;anic text above.
                </p>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* tajweed info sheet: rule detail / legend / word */}
      <Sheet open={!!tajSheet} onOpenChange={(o) => !o && setTajSheet(null)}>
        <SheetContent side="bottom" className="h-[78vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader>
            <SheetTitle className="text-base">
              {tajSheet?.type === 'rule'
                ? `Tajweed rule · ${TAJWEED_RULES[tajSheet.rule].name}`
                : tajSheet?.type === 'word'
                  ? 'Tajweed in this word'
                  : `Tajweed rules & colours (${TAJWEED_RULE_LIST.length} rules)`}
            </SheetTitle>
          </SheetHeader>
          {tajSheet?.type === 'rule' && <TajweedRuleDetailBody rule={tajSheet.rule} count={tajSheet.count} />}
          {tajSheet?.type === 'legend' && <TajweedLegendBody onPick={(rule) => setTajSheet({ type: 'rule', rule })} />}
          {tajSheet?.type === 'word' && <TajweedWordBody word={tajSheet.word} onPick={(rule) => setTajSheet({ type: 'rule', rule })} />}
        </SheetContent>
      </Sheet>

      {/* meaning & tajweed rules dialog */}
      <Dialog open={!!meaningFor} onOpenChange={(o) => { if (!o) { setMeaningFor(null); setMeaningWordIndex(null); stopWordAudio(); setPlayingWordIndex(null) } }}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Meaning & tajweed rules · {s.id}:{meaningFor?.number}</DialogTitle>
          </DialogHeader>
          {meaningFor && (() => {
            const displayText = quranAyahText(meaningFor.uthmani, surahId, meaningFor.number)
            const segs = ayahSegments(taj.markup, surahId, meaningFor.number, meaningFor.bismillahSplit) ?? []
            const rules = rulesInSegments(segs)
            const words = quranDisplayWords(displayText)
            const tajWords = segmentsToWords(segs)
            const tajWordIndices = mapWordsToWbwIndices(tajWords, displayText)
            const selectedTajWord = meaningWordIndex === null ? null : tajWords[tajWordIndices.indexOf(meaningWordIndex)] ?? null
            const selectedRules = selectedTajWord?.rules ?? []
            const selectedIndex = meaningWordIndex ?? 0
            const selected = meaningWordIndex === null ? null : wordDetail(wbw, surahId, meaningFor.number, selectedIndex)
            const selectedWord = meaningWordIndex === null ? null : words.find((w) => w.tokenIndex === meaningWordIndex) ?? null
            const selectedWordText = selectedWord?.text ?? null
            const selectedAudioUrl = selected?.audioUrl
            return (
              <div className="space-y-4">
                <div dir="rtl" className="rounded-xl bg-accent/30 p-3 text-right">
                  <Arabic text={quranDisplayText(displayText)} size={Math.min(30, prefs.arabicFontSize)} />
                </div>
                {selectedWordText && (
                  <div className="rounded-xl border bg-muted/30 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div dir="rtl" className="quran-text font-scheherazade text-2xl">{selectedWordText}</div>
                      <div className="flex flex-wrap gap-2">
                        {selectedAudioUrl ? (
                          <Button size="sm" variant="outline" onClick={() => playWordVoice(selectedAudioUrl, selectedIndex)}>
                            {playingWordIndex === selectedIndex ? '⏸ Playing…' : '▶ Word voice'}
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => speakArabic(selectedWordText)}>🔊 Pronounce</Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => speakArabic(selectedWordText)}>Device voice</Button>
                        <Button size="sm" variant="outline" onClick={() => { playFrom(meaningFor.number); setMeaningFor(null) }}>Ayah recitation</Button>
                      </div>
                    </div>
                    {/* Tajweed first, then meaning, pronunciation & voice */}
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-gold mb-1">Tajweed rules</p>
                      {selectedRules.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedRules.map((r) => (
                            <button key={r} className="rounded-full border px-2 py-1 text-[10px] hover:bg-accent" onClick={() => setTajSheet({ type: 'rule', rule: r })}>
                              <span className="inline-block h-2 w-2 rounded-full mr-1" style={{ background: `var(${TAJWEED_RULES[r].colorVar})` }} />
                              {TAJWEED_RULES[r].name}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">No tajweed rule marker on this word in the markup.</p>
                      )}
                    </div>
                    {!wbw ? (
                      <p className="text-[11px] text-muted-foreground">Loading verified word meanings…</p>
                    ) : selected ? (
                      <>
                        <p className="text-sm"><span className="text-[10px] uppercase tracking-wide text-gold mr-1.5">Word meaning</span>{selected.meaning ?? 'No verified meaning for this token.'}</p>
                        {selected.transliteration && <p className="text-xs italic text-muted-foreground"><span className="not-italic text-[10px] uppercase tracking-wide mr-1.5">Pronounced</span>{selected.transliteration}</p>}
                      </>
                    ) : null}
                    <p className="text-[10px] text-muted-foreground border-t pt-2">
                      Word data and audio: Quran Foundation word-by-word resource, streamed from its CDN.
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Tap any word — tajweed, meaning, real voice &amp; pronunciation</p>
                  <div dir="rtl" className="flex flex-wrap gap-1.5">
                    {words.map((w) => {
                      const wordIndex = w.tokenIndex
                      const detail = wordDetail(wbw, surahId, meaningFor.number, wordIndex)
                      const isPauseMark = !w.arabic || (detail.meaning === null && detail.transliteration === null && detail.audioUrl === null)
                      return (
                        <button
                          key={`${wordIndex}-${w.text}`}
                          disabled={isPauseMark}
                          onClick={() => openWordBreakdown(meaningFor, wordIndex)}
                          className={cn(
                            'rounded-lg border px-2 py-1 text-center disabled:opacity-50',
                            meaningWordIndex === wordIndex ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-accent',
                          )}
                        >
                          <span dir="rtl" className="quran-text font-scheherazade block text-lg leading-tight">{w.text}</span>
                          {detail.meaning && (
                            <span className="block text-[9px] font-sans leading-tight opacity-80 max-w-28">{detail.meaning}</span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
                {meaningFor.transliteration && (
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Transliteration</p>
                    <p className="text-sm italic text-muted-foreground leading-relaxed">{meaningFor.transliteration}</p>
                  </div>
                )}
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Meaning (Saheeh International)</p>
                  <p className="text-sm leading-relaxed">{meaningFor.translation || 'Translation not available for this ayah.'}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Tajweed rules in this ayah</p>
                  {rules.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {rules.map((r) => (
                        <button
                          key={r.rule}
                          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] hover:bg-accent"
                          onClick={() => setTajSheet({ type: 'rule', rule: r.rule, count: r.count })}
                        >
                          <span className="h-2.5 w-2.5 rounded-full border border-black/10" style={{ background: `var(${TAJWEED_RULES[r.rule].colorVar})` }} />
                          {TAJWEED_RULES[r.rule].name} <span className="text-muted-foreground">×{r.count}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No colour-coded tajweed rule markers were found in this ayah&apos;s markup.</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => { openTafsir(meaningFor); setMeaningFor(null) }}>Open tafsir</Button>
                  <Button size="sm" variant="outline" onClick={() => { navigate(`/quiz?surah=${surahId}&ayah=${meaningFor.number}&type=mixed`); setMeaningFor(null) }}>Quiz this ayah</Button>
                  <Button size="sm" onClick={() => { playFrom(meaningFor.number); setMeaningFor(null) }}>Play from here</Button>
                </div>
              </div>
            )
          })()}
        </DialogContent>
      </Dialog>

      {/* share dialog — to the community or outside the app */}
      <Dialog open={!!shareFor} onOpenChange={(o) => !o && setShareFor(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Share {s.id}:{shareFor?.number}</DialogTitle>
          </DialogHeader>
          {shareFor && (
            <div dir="rtl" className="rounded-xl bg-accent/40 p-3 text-right">
              <Arabic text={quranDisplayAyahText(shareFor.uthmani, surahId, shareFor.number)} size={Math.min(26, prefs.arabicFontSize)} />
            </div>
          )}
          <div className="space-y-2">
            <Button className="w-full" onClick={() => shareFor && shareToCommunity(shareFor)}>
              🤝 Share to the community with my words or recitation
            </Button>
            <p className="text-[11px] text-muted-foreground px-1">
              The verse is attached to your post — add a written reflection, or record your own recitation of it, and share both.
            </p>
            <Button
              variant="outline"
              className="w-full"
              onClick={async () => {
                if (!shareFor) return
                try {
                  const display = quranAyahText(shareFor.uthmani, surahId, shareFor.number)
                  const result = await shareAyahAsImage({
                    surahId,
                    ayahNumber: shareFor.number,
                    surahName: data?.surah.nameEnglish ?? `Surah ${surahId}`,
                    arabic: display,
                    translation: shareFor.translation ?? '',
                  })
                  toast.success(result === 'shared' ? 'Ayah image shared' : 'Ayah image saved — you can post it anywhere')
                } catch (e) {
                  if (!(e instanceof Error && e.name === 'AbortError')) toast.error('Could not create the ayah image')
                }
              }}
            >
              🖼️ Share as designed image
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={async () => {
                if (!shareFor) return
                try {
                  const display = quranAyahText(shareFor.uthmani, surahId, shareFor.number)
                  const blob = await renderAyahShareCard({
                    surahId,
                    ayahNumber: shareFor.number,
                    surahName: data?.surah.nameEnglish ?? `Surah ${surahId}`,
                    arabic: display,
                    translation: shareFor.translation ?? '',
                  })
                  setPendingImage({ blob, caption: `${data?.surah.nameEnglish ?? 'Qur\'an'} ${surahId}:${shareFor.number}` })
                  setShareFor(null)
                  navigate('/community')
                  toast.success('Ayah image attached — add a reflection and post')
                } catch {
                  toast.error('Could not create the ayah image')
                }
              }}
            >
              🖼️ Post ayah image to the community
            </Button>
            <Button variant="outline" className="w-full" onClick={() => { if (shareFor) shareExternal(shareFor); setShareFor(null) }}>
              ↗ Share outside the app (text + link)
            </Button>
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => {
                if (!shareFor) return
                copyAyahToClipboard(`${data?.surah.nameEnglish ?? 'Qur\'an'} ${surahId}`, `${surahId}:${shareFor.number}`, shareFor.uthmani, shareFor.translation ?? undefined)
                setShareFor(null)
                toast.success('Copied with source attribution')
              }}
            >
              ⧉ Copy text with attribution
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* quick top / bottom jump arrows — visible while scrolling */}
      <div className="fixed right-4 bottom-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:bottom-28 z-40 flex flex-col gap-2" aria-label="Reading position shortcuts">
        {showTopArrow && (
          <button
            type="button"
            aria-label="Jump to the top of the surah"
            title="Back to top"
            onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
            className="h-11 w-11 rounded-full border bg-background/95 shadow-lg backdrop-blur flex items-center justify-center text-lg hover:bg-accent transition-colors"
          >
            ↑
          </button>
        )}
        {showBottomArrow && (
          <button
            type="button"
            aria-label="Jump to the bottom of the surah"
            title="Go to bottom"
            onClick={() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
            className="h-11 w-11 rounded-full border bg-background/95 shadow-lg backdrop-blur flex items-center justify-center text-lg hover:bg-accent transition-colors"
          >
            ↓
          </button>
        )}
      </div>

      {/* note dialog */}
      <Dialog open={!!noteFor} onOpenChange={(o) => !o && setNoteFor(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">{noteFor?.note ? 'Edit' : 'New'} reflection · {s.id}:{noteFor?.number}</DialogTitle>
          </DialogHeader>
          <Textarea value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} rows={5} placeholder="A personal reflection, a connection, a du'a…" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNoteFor(null)}>Cancel</Button>
            <Button onClick={saveNote}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function IconBtn({ children, label, onClick, active }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn('h-8 w-8 rounded-full text-xs flex items-center justify-center transition-colors', active ? 'bg-primary text-primary-foreground' : 'hover:bg-accent text-muted-foreground')}
    >
      {children}
    </button>
  )
}
