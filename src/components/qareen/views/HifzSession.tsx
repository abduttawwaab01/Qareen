'use client'

// Hifz session — the 8-step memorization flow with spaced-repetition scheduling.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from '../router'
import { apiPost, apiGet, apiDelete, useApiData } from '../api'
import { useSession, usePlayer } from '../store'
import { readFocusLock, writeFocusLock, isFocusActive, type HifzFocusLock } from '../hifzFocus'
import { Arabic, Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Slider } from '@/components/ui/slider'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { ayahWords } from '@/lib/arabic'
import { ReciteCheck } from '../ReciteCheck'

type Passage = { id: string; surahId: number; fromAyah: number; toAyah: number; status: string; confidence: number; timesReviewed: number; dueDate: string }
type ReviewData = {
  dueNow: Passage[]
  upcoming: Passage[]
  freePassages: Passage[]
  focusPassage: Passage | null
  freePractice: boolean
}
type SurahData = { surah: { id: number; nameEnglish: string; nameArabic: string; ayahCount: number }; ayat: { number: number; uthmani: string; translation: string | null; transliteration: string | null }[] }

const STEPS = ['Listen', 'Read', 'Repeat', 'Recite & record', 'Recall check', 'Record & verify', 'Rate', 'Scheduled']

export default function HifzSession({ focusPassage, freePractice }: { focusPassage?: string; freePractice?: boolean }) {
  const { user } = useSession()
  const { navigate } = useRouter()
  const player = usePlayer()
  const query = focusPassage
    ? `?passage=${encodeURIComponent(focusPassage)}`
    : freePractice
      ? '?free=1'
      : ''
  const due = useApiData<ReviewData>(user ? `/hifz/review${query}` : null)

  const queue = useMemo<Passage[]>(() => {
    if (!due.data) return []
    const focus = due.data.focusPassage
    if (focus) {
      const source = due.data.freePassages.length ? due.data.freePassages : due.data.dueNow
      return [focus, ...source.filter((p) => p.id !== focus.id)].slice(0, 60)
    }
    if (freePractice) return due.data.freePassages.slice(0, 60)
    return due.data.dueNow
  }, [due.data, focusPassage, freePractice])

  const [idx, setIdx] = useState(0)
  const [step, setStep] = useState(0)
  const [surah, setSurah] = useState<SurahData | null>(null)
  const [repeats, setRepeats] = useState(3)
  const [recallAnswer, setRecallAnswer] = useState<string[]>([])
  const [checked, setChecked] = useState<null | boolean>(null)
  const [confidence, setConfidence] = useState(3)
  const [schedule, setSchedule] = useState<{ nextReviewIn: string; status: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [focusReady, setFocusReady] = useState(false)
  const [completed, setCompleted] = useState(false)

  // Restore active focus lock (this session only)
  useEffect(() => {
    const local = readFocusLock()
    if (isFocusActive(local)) {
      setFocusMode(true)
      setFocusReady(true)
      // best-effort sync check: if server cleared it, unlock locally
      void apiGet<{ lock: (HifzFocusLock & { clearedAt?: string | null }) | null }>('/hifz/focus').then((r) => {
        if (!r.lock) { writeFocusLock(null); setFocusMode(false); setFocusReady(false) }
      }).catch(() => {})
    }
  }, [])

  // Warn before closing/refreshing while locked
  useEffect(() => {
    if (!focusMode || !focusReady) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [focusMode, focusReady])

  const passage = queue[idx]
  const remainingDue = due.data?.dueNow ?? []
  const nextPlanned = due.data?.upcoming[0] ?? null

  const loadSurah = useCallback(async (surahId: number) => {
    const d = await apiGet<SurahData>(`/quran/surah/${surahId}`)
    setSurah(d)
  }, [])

  useEffect(() => {
    if (passage) void loadSurah(passage.surahId).catch(() => setSurah(null))
  }, [passage?.id])

  useEffect(() => {
    setStep(0); setRecallAnswer([]); setChecked(null); setSchedule(null); setSurah(null)
  }, [idx])

  const ayat = useMemo(() => {
    if (!surah || !passage) return []
    return surah.ayat.filter((a) => a.number >= passage.fromAyah && a.number <= passage.toAyah)
  }, [surah, passage])

  const fullText = ayat.map((a) => a.uthmani).join(' ')

  // recall exercise: missing word from the passage (verified text, checked locally)
  const recallWord = useMemo(() => {
    if (!fullText) return null
    const words = fullText.split(/\s+/).filter(Boolean)
    if (words.length < 4) return null
    const i = 1 + Math.floor(Math.random() * (words.length - 1))
    return { idx: i, answer: words[i], shown: words.map((w, j) => (j === i ? '……' : w)) }
  }, [fullText, idx])

  const recallChoices = useMemo(() => {
    if (!recallWord || !ayat.length) return []
    const pool = new Set<string>()
    for (const a of ayat) for (const w of ayahWords(a.uthmani)) if (w !== recallWord.answer) pool.add(w)
    const distractors = [...pool].filter((w) => w.length > 1).sort(() => Math.random() - 0.5).slice(0, 3)
    return [recallWord.answer, ...distractors].sort(() => Math.random() - 0.5)
  }, [recallWord, ayat])

  function playPassage(times = 1) {
    if (!surah || !passage) return
    const tracks = ayat.map((a) => ({ surahId: passage.surahId, ayahNumber: a.number, label: `${surah.surah.nameEnglish} ${passage.surahId}:${a.number}` }))
    if (times > 1) {
      player.setRepeat('queue', times)
    } else {
      player.setRepeat('off')
    }
    player.playTracks(tracks, 0)
  }

  function persistFocusLock(nextLock: HifzFocusLock | null) {
    writeFocusLock(nextLock)
    if (nextLock) {
      void apiPost('/hifz/focus', { sessionId: nextLock.sessionId, queue: nextLock.queue, currentIndex: nextLock.currentIndex, completed: nextLock.completed }).catch(() => {})
    } else {
      void apiDelete('/hifz/focus').catch(() => {})
    }
  }

  function enableFocusMode() {
    const ids = queue.map((p) => p.id)
    if (!ids.length) return
    const lock: HifzFocusLock = { sessionId: `hifz-${Date.now()}`, queue: ids, currentIndex: idx, completed: [], startedAt: new Date().toISOString() }
    setFocusMode(true)
    setFocusReady(true)
    persistFocusLock(lock)
    toast.success('Focus mode on for this session. Finish the session to unlock navigation.')
  }

  function markFocusCompleted(passageId: string) {
    const lock = readFocusLock()
    if (!lock) return
    const completed = Array.from(new Set([...(lock.completed || []), passageId]))
    const nextLock = { ...lock, completed, currentIndex: idx }
    writeFocusLock(nextLock)
    void apiPost('/hifz/focus', { sessionId: nextLock.sessionId, queue: nextLock.queue, currentIndex: nextLock.currentIndex, completed: nextLock.completed }).catch(() => {})
  }

  async function grade(g: 'AGAIN' | 'HARD' | 'GOOD' | 'EASY') {
    if (!passage) return
    setBusy(true)
    try {
      const res = await apiPost<{ schedule: { nextReviewIn: string; status: string }; encouragement: string }>('/hifz/review', { passageId: passage.id, grade: g, confidence })
      setSchedule(res.schedule)
      if (focusMode) markFocusCompleted(passage.id)
      toast.success(res.encouragement)
      setStep(7)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  function next() {
    const lock = readFocusLock()
    const remaining = queue.slice(idx + 1)
    if (remaining.length > 0) {
      if (lock && focusMode) {
        const nextLock = { ...lock, currentIndex: idx + 1 }
        writeFocusLock(nextLock)
        void apiPost('/hifz/focus', { sessionId: nextLock.sessionId, queue: nextLock.queue, currentIndex: nextLock.currentIndex, completed: nextLock.completed }).catch(() => {})
      }
      setIdx(idx + 1)
    } else {
      // Session finished — offer the next day's/week's passage instead of forcing a redirect.
      if (focusMode) {
        persistFocusLock(null)
        setFocusMode(false)
        setFocusReady(false)
      }
      setCompleted(true)
      due.refetch()
      toast.success('Session complete — steady, gentle progress.')
    }
  }

  if (!user) {
    return <EmptyState icon="🧠" title="Sign in to practice memorization" hint="Your session flow and revision schedule are saved to your account." />
  }
  if (due.loading) return <Spinner />

  if (completed) {
    return (
      <div className="p-4 sm:p-6 max-w-xl mx-auto pb-32">
        <Card className="rounded-2xl text-center">
          <CardContent className="p-7 space-y-4">
            <div className="text-5xl">🌿</div>
            <div className="text-lg font-semibold">Beautiful work — you finished this passage.</div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Nothing is locked. Continue now if you feel ready, or stop here. Your rating has already updated the next review.
            </p>
            <div className="space-y-2 pt-2">
              {remainingDue.length > 0 && (
                <Button className="w-full" onClick={() => navigate('/hifz/session')}>
                  Continue with {remainingDue.length} more due passage{remainingDue.length === 1 ? '' : 's'}
                </Button>
              )}
              {nextPlanned && (
                <Button className="w-full" variant="outline" onClick={() => navigate(`/hifz/session?passage=${nextPlanned.id}`)}>
                  Continue with next planned passage · {nextPlanned.surahId}:{nextPlanned.fromAyah}–{nextPlanned.toAyah}
                  <span className="block text-[10px] font-normal text-muted-foreground">due {new Date(nextPlanned.dueDate).toLocaleDateString()}</span>
                </Button>
              )}
              <Button className="w-full" variant="ghost" onClick={() => navigate('/hifz/session?free=1')}>
                Practise any passage by choice
              </Button>
              <Button className="w-full" variant="ghost" onClick={() => navigate('/hifz')}>
                Back to Hifz dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!queue.length) {
    return (
      <div className="p-6 max-w-xl mx-auto">
        <EmptyState icon="🌿" title="No passage is in this session yet" hint="Create a plan or add a passage from the reader. You can still practise any saved passage whenever you wish." />
        <div className="flex justify-center gap-3 flex-wrap">
          <Button onClick={() => navigate('/hifz')}>Hifz dashboard</Button>
          <Button variant="outline" onClick={() => navigate('/hifz/session?free=1')}>Practise any passage</Button>
          <Button variant="outline" onClick={() => navigate('/hifz/review')}>Schedule</Button>
        </div>
      </div>
    )
  }

  const stepPct = ((step + 1) / 8) * 100

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-36">
      <div className="flex items-center justify-between mb-2 gap-3 flex-wrap">
        <div>
          <h1 className="text-lg font-semibold">Memorization session</h1>
          <p className="text-xs text-muted-foreground">Calm, steady repetition — one passage at a time.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{idx + 1} / {queue.length} passages</Badge>
          {focusMode ? (
            <Badge className="bg-gold/15 text-gold border border-gold/30">Focus mode on</Badge>
          ) : (
            <Button size="sm" variant="outline" onClick={enableFocusMode}>Enable focus mode</Button>
          )}
        </div>
      </div>
      {focusMode && (
        <div className="mb-4 rounded-xl border border-gold/30 bg-gold/[0.06] px-3 py-2 text-xs text-muted-foreground">
          Focus mode is active for this session. Navigation is locked until you finish all {queue.length} passage{queue.length === 1 ? '' : 's'} in this session. Need help? An admin/support can reset this active session.
        </div>
      )}
      <Progress value={stepPct} className="mb-5 h-1.5" />
      <div className="text-xs text-muted-foreground mb-4">Step {step + 1} of 8 · {STEPS[step]} — Surah {passage.surahId}:{passage.fromAyah}–{passage.toAyah}</div>

      <Card className="rounded-2xl min-h-[280px]">
        <CardContent className="p-5 space-y-5">
          {/* Step 1 — Listen */}
          {step === 0 && (
            <>
              <p className="text-sm text-muted-foreground">Listen to the passage calmly, once or twice.</p>
              <Button className="w-full" onClick={() => playPassage(1)} disabled={!surah}>▶ Listen to {passage.surahId}:{passage.fromAyah}–{passage.toAyah}</Button>
            </>
          )}

          {/* Step 2 — Read */}
          {step === 1 && (
            <>
              <p className="text-sm text-muted-foreground">Read the Arabic slowly, tracing each word.</p>
              {ayat.map((a) => (
                <div key={a.number} className="text-right">
                  <Arabic text={a.uthmani} size={30} />
                  {a.translation && <p className="text-xs text-muted-foreground mt-1 text-left">{a.number}. {a.translation}</p>}
                </div>
              ))}
            </>
          )}

          {/* Step 3 — Listen & repeat */}
          {step === 2 && (
            <>
              <Label>Repetitions · {repeats}×</Label>
              <Slider value={[repeats]} min={1} max={10} onValueChange={(v) => setRepeats(v[0])} />
              <Button variant="outline" className="w-full" onClick={() => playPassage(repeats)}>⟳ Listen ×{repeats}</Button>
            </>
          )}

          {/* Step 4 — Recite from memory (hidden) */}
          {step === 3 && (
            <>
              <p className="text-sm text-muted-foreground">Recite from memory — aloud, with your voice recorded so you can compare yourself with the reciter. The text stays hidden until you finish.</p>
              <div className="rounded-xl bg-muted/60 h-28 flex items-center justify-center text-muted-foreground text-sm">Text hidden</div>
              <ReciteCheck
                words={fullText.split(/\s+/).filter(Boolean)}
                label={`${passage.surahId}:${passage.fromAyah}–${passage.toAyah}`}
                onPlayReference={() => playPassage(1)}
              />
              <Button variant="outline" className="w-full" onClick={() => setStep(4)}>Reveal &amp; continue to recall check</Button>
            </>
          )}

          {/* Step 5 — Recall exercise */}
          {step === 4 && (
            <>
              {recallWord ? (
                <>
                  <p className="text-sm text-muted-foreground">Complete the missing word from the passage. (You can continue either way.)</p>
                  <div className="text-right"><Arabic text={recallWord.shown.join(' ')} size={28} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    {recallChoices.map((w, i) => {
                      const picked = recallAnswer.includes(w)
                      const isCorrect = w === recallWord.answer
                      return (
                        <button
                          key={i}
                          onClick={() => { setRecallAnswer([w]); setChecked(w === recallWord.answer) }}
                          className={cn(
                            'rounded-xl border py-3 text-right px-3 transition-colors',
                            checked !== null && isCorrect ? 'border-primary bg-accent' : picked && checked === false ? 'border-destructive/50 bg-destructive/5' : 'hover:bg-muted/50',
                          )}
                        >
                          <span dir="rtl" className="quran-text font-scheherazade text-xl">{w}</span>
                        </button>
                      )
                    })}
                  </div>
                  {checked !== null && (
                    <p className={cn('text-xs', checked ? 'text-primary' : 'text-destructive')}>
                      {checked ? 'Correct — well recalled.' : `Not quite — the verified word is highlighted. You can try again or continue.`}
                    </p>
                  )}
                  {checked === null && <p className="text-xs text-muted-foreground">Pick an answer, or skip ahead if you prefer.</p>}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">This passage is short — continue to the verification step.</p>
              )}
              <Button className="w-full" variant={checked === null ? 'outline' : 'default'} onClick={() => setStep(5)}>{checked === null ? 'Continue without answering' : 'Continue'}</Button>
            </>
          )}

          {/* Step 6 — Verify against text, with voice recording & recitation check */}
          {step === 5 && (
            <>
              <p className="text-sm text-muted-foreground">Record your voice, compare with the reciter, and confirm every word of your recitation. Recording/verification is optional — you can continue when ready.</p>
              <ReciteCheck
                words={fullText.split(/\s+/).filter(Boolean)}
                label={`${passage.surahId}:${passage.fromAyah}–${passage.toAyah}`}
                onPlayReference={() => playPassage(1)}
              />
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">The verified text, word by word:</p>
                {ayat.map((a) => (
                  <div key={a.number} className="text-right rounded-xl bg-accent/40 p-3">
                    <Arabic text={a.uthmani} size={30} />
                  </div>
                ))}
              </div>
              <Button className="w-full" onClick={() => setStep(6)}>Continue to rating</Button>
            </>
          )}

          {/* Step 7 — Rate */}
          {step === 6 && (
            <>
              <Label>How confident do you feel about this passage? · {confidence}/5</Label>
              <Slider value={[confidence]} min={1} max={5} onValueChange={(v) => setConfidence(v[0])} />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" disabled={busy} onClick={() => grade('AGAIN')}>Needs repetition</Button>
                <Button variant="outline" disabled={busy} onClick={() => grade('HARD')}>Was difficult</Button>
                <Button disabled={busy} onClick={() => grade('GOOD')}>Recalled well</Button>
                <Button variant="outline" className="border-gold" disabled={busy} onClick={() => grade('EASY')}>Effortless</Button>
              </div>
              <p className="text-[10px] text-muted-foreground">Your rating sets the next review interval — transparent, adjustable, and always kind.</p>
            </>
          )}

          {/* Step 8 — Scheduled */}
          {step === 7 && schedule && (
            <>
              <div className="text-center py-4">
                <div className="text-3xl mb-2">🌿</div>
                <div className="font-medium">Next review in {schedule.nextReviewIn}</div>
                <Badge variant="outline" className="mt-2 border-primary text-primary">Now {schedule.status}</Badge>
                <p className="text-xs text-muted-foreground mt-3">Small, steady reviews build lifelong retention.</p>
              </div>
              <Button className="w-full" onClick={next}>{idx < queue.length - 1 ? 'Next passage' : 'Finish this session'}</Button>
            </>
          )}
        </CardContent>
      </Card>

      {/* nav */}
      <div className="flex justify-between mt-4 gap-2">
        <Button variant="ghost" disabled={step === 0} onClick={() => setStep(Math.max(0, step - 1))}>Back</Button>
        {step < 6 && step !== 3 && step !== 4 && step !== 5 && (
          <Button onClick={() => setStep(step + 1)}>Continue</Button>
        )}
        {step === 5 && <Button onClick={() => setStep(6)}>Continue to rating</Button>}
        {step < 7 && <Button variant="ghost" className="text-muted-foreground" onClick={next}>Skip passage</Button>}
      </div>
    </div>
  )
}
