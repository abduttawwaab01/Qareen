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
import type { ReciteScore } from '@/lib/recite-check'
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

  // Exactly one ayah (one passage) per session — a 5-ayah/day plan is 5 sessions.
  const passage = useMemo<Passage | null>(() => {
    if (!due.data) return null
    if (due.data.focusPassage) return due.data.focusPassage
    if (freePractice) return due.data.freePassages[0] ?? null
    return due.data.dueNow[0] ?? null
  }, [due.data, freePractice])

  const [lastGrade, setLastGrade] = useState<'AGAIN' | 'HARD' | 'GOOD' | 'EASY' | null>(null)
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
  const [reciteResult, setReciteResult] = useState<ReciteScore | null>(null)
  const [verifyResult, setVerifyResult] = useState<ReciteScore | null>(null)
  const [reciteOverride, setReciteOverride] = useState(false)
  const [verifyOverride, setVerifyOverride] = useState(false)
  const [step5Checking, setStep5Checking] = useState(false)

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

  const remainingDue = (due.data?.dueNow ?? []).filter((p) => p.id !== passage?.id)
  const nextPlanned = due.data?.upcoming[0] ?? null

  const loadSurah = useCallback(async (surahId: number) => {
    const d = await apiGet<SurahData>(`/quran/surah/${surahId}`)
    setSurah(d)
  }, [])

  useEffect(() => {
    if (passage) void loadSurah(passage.surahId).catch(() => {})
  }, [passage?.id])

  const ayat = useMemo(() => {
    if (!surah || !passage) return []
    return surah.ayat.filter((a) => a.number >= passage.fromAyah && a.number <= passage.toAyah)
  }, [surah, passage])

  const currentAyah = ayat[0] ?? null
  const fullText = ayat.map((a) => a.uthmani).join(' ')

  // recall exercise: missing word from the passage (verified text, checked locally)
  const recallWord = useMemo(() => {
    if (!fullText) return null
    const words = fullText.split(/\s+/).filter(Boolean)
    if (words.length < 4) return null
    const i = 1 + Math.floor(Math.random() * (words.length - 1))
    return { idx: i, answer: words[i], shown: words.map((w, j) => (j === i ? '……' : w)) }
  }, [fullText])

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
    if (!passage) return
    const ids = [passage.id]
    const lock: HifzFocusLock = { sessionId: `hifz-${Date.now()}`, queue: ids, currentIndex: 0, completed: [], startedAt: new Date().toISOString() }
    setFocusMode(true)
    setFocusReady(true)
    persistFocusLock(lock)
    toast.success('Focus mode on for this session. Finish the session to unlock navigation.')
  }

  function markFocusCompleted(passageId: string) {
    const lock = readFocusLock()
    if (!lock) return
    const completed = Array.from(new Set([...(lock.completed || []), passageId]))
    const nextLock = { ...lock, completed, currentIndex: 0 }
    writeFocusLock(nextLock)
    void apiPost('/hifz/focus', { sessionId: nextLock.sessionId, queue: nextLock.queue, currentIndex: nextLock.currentIndex, completed: nextLock.completed }).catch(() => {})
  }

  async function grade(g: 'AGAIN' | 'HARD' | 'GOOD' | 'EASY') {
    if (!passage) return
    setBusy(true)
    try {
      const recite = verifyResult ?? reciteResult
      // A recitation that was not "tally" brings the ayah back for another round.
      const finalGrade = recite && !recite.passed ? 'AGAIN' : g
      const res = await apiPost<{ schedule: { nextReviewIn: string; status: string }; encouragement: string }>('/hifz/review', {
        passageId: passage.id,
        grade: finalGrade,
        confidence,
        recite: recite
          ? {
              score: recite.score,
              passed: recite.passed,
              mistakes: recite.mistakes,
              wrongCount: recite.wrongCount,
              skippedCount: recite.skippedCount,
              mode: recite.mode,
              transcript: recite.transcript.slice(0, 1000),
            }
          : null,
      })
      setSchedule(res.schedule)
      setLastGrade(finalGrade)
      if (focusMode) markFocusCompleted(passage.id)
      toast.success(res.encouragement)
      setStep(7)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  function finish() {
    // One ayah per session — unlock and offer the next ayah as a fresh session.
    if (focusMode) {
      persistFocusLock(null)
      setFocusMode(false)
      setFocusReady(false)
    }
    setCompleted(true)
    due.refetch()
    toast.success('Ayah session complete — steady, gentle progress.')
  }

  function startNextSession(id: string) {
    navigate(`/hifz/session?passage=${encodeURIComponent(id)}`)
  }

  if (!user) {
    // Never trap a logged-out user in a focus-locked session.
    if (typeof window !== 'undefined') {
      try { localStorage.removeItem('qareen:hifz-focus') } catch {}
    }
    return (
      <div className="p-4 sm:p-6 max-w-xl mx-auto pb-32">
        <EmptyState icon="🧠" title="Sign in to practice memorization" hint="Your session flow and revision schedule are saved to your account." />
        <div className="mt-4 flex justify-center">
          <Button onClick={() => navigate('/auth/signin')}>Sign in</Button>
        </div>
      </div>
    )
  }
  if (due.loading) return <Spinner />

  if (completed) {
    const repeatAyah = lastGrade === 'AGAIN' || lastGrade === 'HARD'
    return (
      <div className="p-4 sm:p-6 max-w-xl mx-auto pb-32">
        <Card className="rounded-2xl text-center">
          <CardContent className="p-7 space-y-4">
            <div className="text-5xl">🎉🌿</div>
            <div className="text-lg font-semibold">
              {repeatAyah ? 'This ayah needs one more gentle round' : `Beautiful work — ${passage?.surahId}:${passage?.fromAyah} is done`}
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {repeatAyah
                ? 'Repeat this ayah until it feels firm, then move to the next one. You can also continue to the next ayah whenever you prefer.'
                : 'Each ayah has its own session. Nothing is locked — start the next ayah now, or stop here. Your rating has already updated the next review.'}
            </p>
            <div className="space-y-2 pt-2">
              {repeatAyah && passage && (
                <Button className="w-full" onClick={() => startNextSession(passage.id)}>
                  ⟳ Practise {passage.surahId}:{passage.fromAyah} again
                </Button>
              )}
              {remainingDue.length > 0 && (
                <Button className="w-full" variant={repeatAyah ? 'outline' : 'default'} onClick={() => startNextSession(remainingDue[0].id)}>
                  Start next ayah session · {remainingDue[0].surahId}:{remainingDue[0].fromAyah}
                  <span className="block text-[10px] font-normal opacity-80">
                    {remainingDue.length} ayah session{remainingDue.length === 1 ? '' : 's'} still due today
                  </span>
                </Button>
              )}
              {nextPlanned && (
                <Button className="w-full" variant="outline" onClick={() => startNextSession(nextPlanned.id)}>
                  Continue with next planned ayah · {nextPlanned.surahId}:{nextPlanned.fromAyah}
                  <span className="block text-[10px] font-normal text-muted-foreground">due {new Date(nextPlanned.dueDate).toLocaleDateString()}</span>
                </Button>
              )}
              <Button className="w-full" variant="ghost" onClick={() => navigate('/hifz/session?free=1')}>
                Practise any ayah by choice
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

  if (!passage) {
    return (
      <div className="p-6 max-w-xl mx-auto">
        <EmptyState icon="🌿" title="No ayah is in this session yet" hint="Create a plan or add ayat from the reader. You can still practise any saved ayah whenever you wish." />
        <div className="flex justify-center gap-3 flex-wrap">
          <Button onClick={() => navigate('/hifz')}>Hifz dashboard</Button>
          <Button variant="outline" onClick={() => navigate('/hifz/session?free=1')}>Practise any ayah</Button>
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
          <p className="text-xs text-muted-foreground">One ayah per session — calm, steady repetition.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">1 ayah / session · {remainingDue.length + 1} due today</Badge>
          {focusMode ? (
            <Badge className="bg-gold/15 text-gold border border-gold/30">Focus mode on</Badge>
          ) : (
            <Button size="sm" variant="outline" onClick={enableFocusMode}>Enable focus mode</Button>
          )}
        </div>
      </div>
      {focusMode && (
        <div className="mb-4 rounded-xl border border-gold/30 bg-gold/[0.06] px-3 py-2 text-xs text-muted-foreground">
          Focus mode is active for this session. Navigation is locked until you finish this ayah session. Need help? An admin/support can reset this active session.
        </div>
      )}
      <Progress value={stepPct} className="mb-5 h-1.5" />
      <div className="text-xs text-muted-foreground mb-4">Step {step + 1} of 8 · {STEPS[step]} — Surah {passage.surahId}:{passage.fromAyah}</div>

      <Card className="rounded-2xl min-h-[280px]">
        <CardContent className="p-5 space-y-5">
          {/* Step 1 — Listen */}
          {step === 0 && (
            <>
              <p className="text-sm text-muted-foreground">Follow the Arabic text while you listen to the recitation — calmly, once or twice.</p>
              {currentAyah && (
                <div className="rounded-2xl border bg-primary/[0.03] p-4">
                  <p dir="rtl" className="text-2xl sm:text-3xl leading-[2.1] text-right font-arabic">{currentAyah.uthmani} <span className="text-gold text-xl">﴿{currentAyah.number}﴾</span></p>
                  {currentAyah.translation && <p className="text-xs text-muted-foreground mt-2 text-left" dir="ltr">{currentAyah.translation}</p>}
                </div>
              )}
              <Button className="w-full" onClick={() => playPassage(1)} disabled={!surah}>▶ Listen to {passage.surahId}:{passage.fromAyah}</Button>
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
              <p className="text-sm text-muted-foreground">Read along with the Arabic text as you repeat the recitation.</p>
              {currentAyah && (
                <div className="rounded-2xl border bg-primary/[0.03] p-4">
                  <p dir="rtl" className="text-2xl sm:text-3xl leading-[2.1] text-right font-arabic">{currentAyah.uthmani} <span className="text-gold text-xl">﴿{currentAyah.number}﴾</span></p>
                </div>
              )}
              <Label>Repetitions · {repeats}×</Label>
              <Slider value={[repeats]} min={1} max={10} onValueChange={(v) => setRepeats(v[0])} />
              <Button variant="outline" className="w-full" onClick={() => playPassage(repeats)}>⟳ Listen ×{repeats}</Button>
            </>
          )}

          {/* Step 4 — Recite from memory, see live transcript, then reveal & compare */}
          {step === 3 && (
            <>
              <p className="text-sm text-muted-foreground">Recite the ayah from memory — the verse is hidden while you recite. Your words appear live in Arabic; stop to reveal the ayah and compare every word. Full tally needed ✅.</p>
              <ReciteCheck
                words={fullText.split(/\s+/).filter(Boolean)}
                ayat={ayat.map((a) => ({ number: a.number, uthmani: a.uthmani }))}
                label={`${passage.surahId}:${passage.fromAyah}${passage.toAyah !== passage.fromAyah ? `-${passage.toAyah}` : ''}`}
                surahId={passage.surahId}
                ayahNumber={passage.fromAyah}
                required
                onResult={setReciteResult}
                onPlayReference={() => playPassage(1)}
              />
              {reciteResult?.passed || reciteOverride ? (
                <Button className="w-full" onClick={() => setStep(4)}>Continue to recall check →</Button>
              ) : (
                <div className="space-y-1.5">
                  <Button className="w-full" variant="outline" disabled onClick={() => {}}>
                    {reciteResult ? 'Get a full tally to continue' : 'Verify your recitation to continue'}
                  </Button>
                  {reciteResult && !reciteResult.passed && (
                    <button
                      type="button"
                      className="w-full text-center text-[11px] text-muted-foreground underline"
                      onClick={() => { setReciteOverride(true); toast('Marked as not tally — this ayah will return for another round.') }}
                    >
                      Continue anyway (mark as not tally)
                    </button>
                  )}
                </div>
              )}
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

          {/* Step 6 — Final recitation from memory, then reveal & compare */}
          {step === 5 && (
            <>
              <p className="text-sm text-muted-foreground">Recite once more from memory. Your words appear live in Arabic; stop to reveal the ayah. Green = correct, red = misread, amber = skipped. Get a full tally ✅.</p>
              <ReciteCheck
                words={fullText.split(/\s+/).filter(Boolean)}
                ayat={ayat.map((a) => ({ number: a.number, uthmani: a.uthmani }))}
                label={`${passage.surahId}:${passage.fromAyah}${passage.toAyah !== passage.fromAyah ? `-${passage.toAyah}` : ''}`}
                surahId={passage.surahId}
                ayahNumber={passage.fromAyah}
                required
                onResult={setVerifyResult}
                onPlayReference={() => playPassage(1)}
                onActiveChange={setStep5Checking}
              />
              {!step5Checking && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">The verified text, word by word:</p>
                  {ayat.map((a) => (
                    <div key={a.number} className="text-right rounded-xl bg-accent/40 p-3">
                      <Arabic text={a.uthmani} size={30} />
                    </div>
                  ))}
                </div>
              )}
              {verifyResult?.passed || verifyOverride ? (
                <Button className="w-full" onClick={() => setStep(6)}>Continue to rating →</Button>
              ) : (
                <div className="space-y-1.5">
                  <Button className="w-full" variant="outline" disabled onClick={() => {}}>
                    {verifyResult ? 'Get a full tally to rate this ayah' : 'Verify your recitation to continue'}
                  </Button>
                  {verifyResult && !verifyResult.passed && (
                    <button
                      type="button"
                      className="w-full text-center text-[11px] text-muted-foreground underline"
                      onClick={() => { setVerifyOverride(true); toast('Marked as not tally — this ayah will return for another round.') }}
                    >
                      Continue anyway (mark as not tally)
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* Step 7 — Rate */}
          {step === 6 && (
            <>
              <Label>How confident do you feel about this ayah? · {confidence}/5</Label>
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
                <div className="flex justify-center gap-2 flex-wrap mt-2">
                  <Badge variant="outline" className="border-primary text-primary">Now {schedule.status}</Badge>
                  {reciteResult && (
                    <Badge variant="outline" className={cn(reciteResult.passed ? 'border-primary text-primary' : 'border-destructive text-destructive')}>
                      {reciteResult.passed ? '✅ Recitation tally' : `⚠️ ${reciteResult.mistakes} word${reciteResult.mistakes === 1 ? '' : 's'} flagged`}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-3">Small, steady reviews build lifelong retention.</p>
              </div>
              <Button className="w-full" onClick={finish}>Finish this ayah</Button>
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
        {step < 7 && <Button variant="ghost" className="text-muted-foreground" onClick={finish}>Skip ayah</Button>}
      </div>
    </div>
  )
}
