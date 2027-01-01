'use client'

// Hifz session — the 9-step memorization flow with spaced-repetition scheduling.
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
import type { ReciteScore } from '@/lib/recite-check'
import { quranDisplayAyahText } from '@/lib/arabic'
import { ReciteCheck } from '../ReciteCheck'
import { FillMissingWords, type FillResult } from '../FillMissingWords'
import { HideWordsDrill, RecallDrill, type DrillAyah } from '../HifzWordDrills'
import { ScrabbleDrill } from '../ScrabbleDrill'
import { HIFZ_STEPS, REPEAT_DEFAULT, REPEAT_MAX, REPEAT_MIN, wordKey, type HidePercent, type ScrabbleResult } from '@/lib/hifz-drills'

type Award = { id: string; kind: string; title: string; subtitle?: string; tierLabel?: string; serial?: string }
type Passage = { id: string; surahId: number; fromAyah: number; toAyah: number; status: string; confidence: number; timesReviewed: number; dueDate: string }
type ReviewData = {
  dueNow: Passage[]
  upcoming: Passage[]
  freePassages: Passage[]
  focusPassage: Passage | null
  freePractice: boolean
}
type SurahData = { surah: { id: number; nameEnglish: string; nameArabic: string; ayahCount: number }; ayat: { number: number; uthmani: string; translation: string | null; transliteration: string | null }[] }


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
  const [awards, setAwards] = useState<Award[]>([])
  const [step, setStep] = useState(0)
  const [surah, setSurah] = useState<SurahData | null>(null)
  const [repeats, setRepeats] = useState(REPEAT_DEFAULT)
  const [confidence, setConfidence] = useState(3)
  const [schedule, setSchedule] = useState<{ nextReviewIn: string; status: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [focusReady, setFocusReady] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [blankResult, setBlankResult] = useState<FillResult | null>(null)
  const [scrabbleResult, setScrabbleResult] = useState<ScrabbleResult | null>(null)
  const [verifyResult, setVerifyResult] = useState<ReciteScore | null>(null)
  const [verifyOverride, setVerifyOverride] = useState(false)
  const [hidePercent, setHidePercent] = useState<HidePercent>(25)
  const [hideRevealed, setHideRevealed] = useState<Set<string>>(() => new Set())
  const [recallRevealed, setRecallRevealed] = useState<Set<string>>(() => new Set())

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
  // Mushaf-true display: the embedded Bismillah presentation prefix of ayah 1
  // is not part of the ayah's own text, and Quranic annotation signs attach to
  // the word they govern — exactly as the reader shows them.
  const fullText = ayat.map((a) => quranDisplayAyahText(a.uthmani, passage?.surahId, a.number)).join(' ')
  const drillAyat = useMemo<DrillAyah[]>(
    () => ayat.map((a) => ({
      number: a.number,
      words: quranDisplayAyahText(a.uthmani, passage?.surahId, a.number).split(/\s+/).filter(Boolean),
      translation: a.translation,
    })),
    [ayat, passage?.surahId],
  )

  // Fresh passage => fresh hide/recall/verification state and first step.
  useEffect(() => {
    setStep(0)
    setHidePercent(25)
    setHideRevealed(new Set())
    setRecallRevealed(new Set())
    setBlankResult(null)
    setScrabbleResult(null)
    setVerifyResult(null)
    setVerifyOverride(false)
    setSchedule(null)
    setLastGrade(null)
    setAwards([])
  }, [passage?.id])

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
      const recite = verifyResult
      const reciteUnjudged = !!recite && (recite.unjudged === true || recite.words.some((w) => w.verdict === 'unjudged'))
      // An incomplete recitation, missed blank or wrong Scrabble order brings
      // the ayah back for another round.
      const finalGrade = (recite && !recite.passed) || (blankResult && !blankResult.passed) || (scrabbleResult && !scrabbleResult.passed) ? 'AGAIN' : g
      const res = await apiPost<{ schedule: { nextReviewIn: string; status: string }; encouragement: string; awards?: Award[] }>('/hifz/review', {
        passageId: passage.id,
        grade: finalGrade,
        confidence,
        recite: recite
          ? reciteUnjudged
            ? {
                passed: false,
                unjudged: true,
                mode: recite.mode,
                transcript: recite.transcript.slice(0, 1000),
              }
            : {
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
      setAwards(res.awards ?? [])
      if (focusMode) markFocusCompleted(passage.id)
      toast.success(res.encouragement)
      setStep(8)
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
            {schedule && (
              <p className="text-xs text-muted-foreground">Next review in {schedule.nextReviewIn} · status {schedule.status}</p>
            )}
            {awards.length > 0 && (
              <div className="rounded-2xl border border-gold/50 bg-gold/[0.08] p-4 text-left space-y-2">
                <div className="text-sm font-semibold text-gold-foreground">🏅 Hifz certificate{awards.length > 1 ? 's' : ''} unlocked!</div>
                {awards.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-background/70 border px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{a.title}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{a.tierLabel} · {a.serial}</div>
                    </div>
                    <Button size="sm" variant="outline" className="shrink-0" onClick={() => navigate('/certificate', { view: a.id })}>View</Button>
                  </div>
                ))}
              </div>
            )}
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

  const stepPct = ((step + 1) / HIFZ_STEPS.length) * 100

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-36">
      <div className="flex items-center justify-between mb-2 gap-3 flex-wrap">
        <div>
          <h1 className="text-lg font-semibold">Memorization session</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">1 / session · {remainingDue.length + 1} due</Badge>
          {focusMode ? (
            <span className="text-gold text-lg" title="Focus mode on" aria-label="Focus mode on">🔒</span>
          ) : (
            <Button size="sm" variant="outline" onClick={enableFocusMode} title="Enable focus mode" aria-label="Enable focus mode">🔒</Button>
          )}
        </div>
      </div>
      {focusMode && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-gold/30 bg-gold/[0.06] px-3 py-1.5 text-xs text-muted-foreground" title="Navigation is locked until you finish this ayah. An admin can reset it if needed.">
          <span aria-hidden="true">🔒</span>
          <span className="sr-only">Navigation is locked until you finish this ayah. An admin can reset it if needed.</span>
        </div>
      )}
      <Progress value={stepPct} className="mb-4 h-1.5" />
      <div className="text-[11px] text-muted-foreground mb-1">{step + 1}/{HIFZ_STEPS.length} · {HIFZ_STEPS[step].label} · {passage.surahId}:{passage.fromAyah}</div>
      <p className="text-xs text-muted-foreground mb-3">{HIFZ_STEPS[step].hint}</p>

      <Card className="rounded-2xl min-h-[280px]">
        <CardContent className="p-5 space-y-5">
          {/* Step 1 — Listen */}
          {step === 0 && (
            <>
              {currentAyah && (
                <div className="rounded-2xl border bg-primary/[0.03] p-4">
                  <p dir="rtl" className="text-2xl sm:text-3xl leading-[2.1] text-right font-arabic"><span className="quran-text">{quranDisplayAyahText(currentAyah.uthmani, passage?.surahId, currentAyah.number)}</span> <span className="text-gold text-xl">﴿{currentAyah.number}﴾</span></p>
                  {currentAyah.translation && <p className="text-xs text-muted-foreground mt-2 text-left" dir="ltr">{currentAyah.translation}</p>}
                </div>
              )}
              <Button className="w-full" onClick={() => playPassage(1)} disabled={!surah}>▶ Listen to {passage.surahId}:{passage.fromAyah}</Button>
            </>
          )}

          {/* Step 2 — Read */}
          {step === 1 && (
            <>
              {ayat.map((a) => (
                <div key={a.number} className="text-right">
                  <Arabic text={quranDisplayAyahText(a.uthmani, passage?.surahId, a.number)} size={30} />
                  {a.translation && <p className="text-xs text-muted-foreground mt-1 text-left">{a.number}. {a.translation}</p>}
                </div>
              ))}
            </>
          )}

          {/* Step 3 — Listen & repeat (times adjustable 1–10) */}
          {step === 2 && (
            <>
              {currentAyah && (
                <div className="rounded-2xl border bg-primary/[0.03] p-4">
                  <p dir="rtl" className="text-2xl sm:text-3xl leading-[2.1] text-right font-arabic"><span className="quran-text">{quranDisplayAyahText(currentAyah.uthmani, passage?.surahId, currentAyah.number)}</span> <span className="text-gold text-xl">﴿{currentAyah.number}﴾</span></p>
                </div>
              )}
              <Label>Repetitions · {repeats}×</Label>
              <Slider value={[repeats]} min={REPEAT_MIN} max={REPEAT_MAX} onValueChange={(v) => setRepeats(v[0])} aria-label="Listen and repeat count" />
              <Button variant="outline" className="w-full" onClick={() => playPassage(repeats)}>⟳ Listen &amp; repeat ×{repeats}</Button>
              <p className="text-[11px] text-muted-foreground text-center">Recite aloud with the reciter each time the ayah plays.</p>
            </>
          )}

          {/* Step 4 — Hide words (25 / 50 / 75 / 100%) */}
          {step === 3 && (
            <>
              <HideWordsDrill
                ayat={drillAyat}
                percent={hidePercent}
                revealed={hideRevealed}
                onPercentChange={setHidePercent}
                onReveal={(key) => setHideRevealed((prev) => {
                  const next = new Set(prev)
                  next.add(key)
                  return next
                })}
              />
              <Button className="w-full" onClick={() => setStep(4)} disabled={drillAyat.length === 0}>
                Recited with hidden words →
              </Button>
            </>
          )}

          {/* Step 5 — Recall (all hidden, first-letter hints, tap each word to reveal) */}
          {step === 4 && (
            <>
              <RecallDrill
                ayat={drillAyat}
                revealed={recallRevealed}
                onReveal={(key) => setRecallRevealed((prev) => {
                  const next = new Set(prev)
                  next.add(key)
                  return next
                })}
                onRevealAll={() => setRecallRevealed(new Set(drillAyat.flatMap((a) => a.words.map((_, i) => wordKey(a.number, i)))))}
                onReset={() => setRecallRevealed(new Set())}
              />
              <Button className="w-full" onClick={() => setStep(5)} disabled={drillAyat.length === 0}>
                Ready for the word picker →
              </Button>
            </>
          )}

          {/* Step 6 — Pick the right words (missing-word choices) */}
          {step === 5 && (
            <>
              <FillMissingWords
                words={fullText.split(/\s+/).filter(Boolean)}
                onResult={setBlankResult}
                onPlayReference={() => playPassage(1)}
              />
              <Button
                className="w-full"
                variant={blankResult ? 'default' : 'outline'}
                disabled={!blankResult}
                onClick={() => {
                  if (blankResult && !blankResult.passed) toast('Some blanks were missed — this ayah will return for another round.')
                  setStep(6)
                }}
              >
                {blankResult ? 'Continue to Scrabble →' : 'Fill every blank to continue'}
              </Button>
            </>
          )}

          {/* Step 7 — Scrabble (tap scrambled words into the correct order) */}
          {step === 6 && (
            <>
              <ScrabbleDrill
                words={fullText.split(/\s+/).filter(Boolean)}
                seedKey={`${passage.surahId}:${passage.fromAyah}-${passage.toAyah}`}
                onCheck={setScrabbleResult}
                onReset={() => setScrabbleResult(null)}
              />
              <Button
                className="w-full"
                variant={scrabbleResult ? 'default' : 'outline'}
                disabled={!scrabbleResult}
                onClick={() => {
                  if (scrabbleResult && !scrabbleResult.passed) toast('The order was not fully correct — this ayah will return for another round.')
                  setStep(7)
                }}
              >
                {scrabbleResult ? 'Continue to read & check →' : 'Check the word order to continue'}
              </Button>
            </>
          )}

          {/* Step 8 — Read & check with the calibrated Quran Lab engine */}
          {step === 7 && (
            <>
              <ReciteCheck
                words={fullText.split(/\s+/).filter(Boolean)}
                ayat={ayat.map((a) => ({ number: a.number, uthmani: a.uthmani }))}
                label={`${passage.surahId}:${passage.fromAyah}${passage.toAyah !== passage.fromAyah ? `-${passage.toAyah}` : ''}`}
                surahId={passage.surahId}
                ayahNumber={passage.fromAyah}
                required
                onResult={(score) => {
                  setVerifyResult(score)
                  if (!score) setVerifyOverride(false)
                }}
                onPlayReference={() => playPassage(1)}
              />
              {verifyResult?.passed || verifyOverride ? (
                <Button className="w-full" onClick={() => setStep(8)}>Continue to grading →</Button>
              ) : (
                <div className="space-y-1.5">
                  <Button className="w-full" variant="outline" disabled onClick={() => {}}>
                    {verifyResult ? 'Pass the recitation check to continue' : 'Verify your recitation to continue'}
                  </Button>
                  {verifyResult && !verifyResult.passed && (
                    <button
                      type="button"
                      className="w-full text-center text-[11px] text-muted-foreground underline"
                      onClick={() => { setVerifyOverride(true); toast('Marked for review — this ayah will return for another round.') }}
                    >
                      Continue anyway (marked for review)
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* Step 9 — Grading (final task) */}
          {step === 8 && (
            <>
              {schedule ? (
                <>
                  <div className="text-center py-4">
                    <div className="text-3xl mb-2">🌿</div>
                    <div className="font-medium">Next review in {schedule.nextReviewIn}</div>
                    <div className="flex justify-center gap-2 flex-wrap mt-2">
                      <Badge variant="outline" className="border-primary text-primary">Now {schedule.status}</Badge>
                      {blankResult && (
                        <Badge variant="outline" className={cn(blankResult.passed ? 'border-primary text-primary' : 'border-destructive text-destructive')}>
                          {blankResult.passed ? '✅ All blanks correct' : `⚠️ ${blankResult.total - blankResult.correct} blank${blankResult.total - blankResult.correct === 1 ? '' : 's'} missed`}
                        </Badge>
                      )}
                      {scrabbleResult && (
                        <Badge variant="outline" className={cn(scrabbleResult.passed ? 'border-primary text-primary' : 'border-destructive text-destructive')}>
                          {scrabbleResult.passed ? '✅ Scrabble order correct' : `⚠️ Scrabble: ${scrabbleResult.correct}/${scrabbleResult.total} in place`}
                        </Badge>
                      )}
                      {verifyResult && (
                        <Badge variant="outline" className={cn(verifyResult.passed ? 'border-primary text-primary' : 'border-destructive text-destructive')}>
                          {verifyResult.passed
                            ? '✅ Recitation passed'
                            : verifyResult.unjudged === true || verifyResult.words.some((w) => w.verdict === 'unjudged')
                              ? '⊙ Recitation not checked'
                              : `⚠️ ${verifyResult.wrongCount} flagged, ${verifyResult.skippedCount} not reached`}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button className="w-full" onClick={finish}>Finish this ayah</Button>
                </>
              ) : (
                <>
                  <Label>How confident do you feel about this ayah? · {confidence}/5</Label>
                  <Slider value={[confidence]} min={1} max={5} onValueChange={(v) => setConfidence(v[0])} aria-label="Confidence rating" />
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" disabled={busy} onClick={() => grade('AGAIN')}>Needs repetition</Button>
                    <Button variant="outline" disabled={busy} onClick={() => grade('HARD')}>Was difficult</Button>
                    <Button disabled={busy} onClick={() => grade('GOOD')}>Recalled well</Button>
                    <Button variant="outline" className="border-gold" disabled={busy} onClick={() => grade('EASY')}>Effortless</Button>
                  </div>
                  {((verifyResult && !verifyResult.passed) || (blankResult && !blankResult.passed) || (scrabbleResult && !scrabbleResult.passed)) && (
                    <p className="text-[11px] text-muted-foreground text-center">
                      A missed word check, blank or Scrabble order will bring this ayah back for another gentle round.
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* nav */}
      <div className="flex justify-between mt-4 gap-2">
        <Button
          variant="ghost"
          disabled={step === 0 || (step === 8 && !!schedule)}
          onClick={() => {
            if (step === 7) {
              setVerifyResult(null)
              setVerifyOverride(false)
            }
            if (step === 6) setScrabbleResult(null)
            if (step === 5) setBlankResult(null)
            setStep(Math.max(0, step - 1))
          }}
        >Back</Button>
        {step < 3 && (
          <Button onClick={() => setStep(step + 1)}>Continue</Button>
        )}
        {step < 8 && <Button variant="ghost" className="text-muted-foreground" onClick={finish}>Skip ayah</Button>}
      </div>
    </div>
  )
}
