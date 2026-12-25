'use client'

// ReciteCheck — recite the ayah aloud and get an honest, word-by-word tally.
//
// The Arabic text stays visible and each word is flagged live / after the take:
//   🟢 correct  ·  🔴 wrong (a different word was heard)  ·  🟡 skipped
// "Tally ✓" only appears when every expected word is correct — otherwise the
// learner can retry until their recitation matches the verified ayah.
//
// Verification modes (best available first):
//  1. Server-side Arabic ASR when configured (audio transient, never stored),
//  2. Chrome/Edge Web Speech API live Arabic dictation,
//  3. Guided self-check — tap the words you stumbled on.
// Tajweed beauty remains the work of a qualified teacher; this checks words
// and order, transparently.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { scoreRecitation, speechRecognitionAvailable, startSpeechSession, type ReciteScore, type ReciteSession } from '@/lib/recite-check'
import { apiGet } from './api'
import { ensureLocalAsr, transcribeLocal, getLocalAsrStatus, onLocalAsrStatus, type LocalAsrStatus } from '@/lib/local-asr'

type Phase = 'idle' | 'recording' | 'recording-verify' | 'scoring' | 'done'

export function ReciteCheck({
  words,
  label,
  onPlayReference,
  surahId,
  ayahNumber,
  required = false,
  onResult,
}: {
  words: string[]
  label: string
  onPlayReference: () => void
  surahId?: number
  ayahNumber?: number
  required?: boolean
  onResult?: (score: ReciteScore) => void
}) {
  const supported = speechRecognitionAvailable()
  const [phase, setPhase] = useState<Phase>('idle')
  const [takeUrl, setTakeUrl] = useState<string | null>(null)
  const [takeBlob, setTakeBlob] = useState<Blob | null>(null)
  const [secs, setSecs] = useState(0)
  const [partial, setPartial] = useState('')
  const [result, setResult] = useState<ReciteScore | null>(null)
  const [guidedMissed, setGuidedMissed] = useState<Set<number>>(new Set())
  const [guidedOpen, setGuidedOpen] = useState(false)
  const [guidedPos, setGuidedPos] = useState(0)
  const [guidedMarks, setGuidedMarks] = useState<Record<number, 'correct' | 'wrong'>>({})
  const [serverAsr, setServerAsr] = useState(false)
  const [localAsrStatus, setLocalAsrStatus] = useState<LocalAsrStatus>(getLocalAsrStatus())
  const [attempts, setAttempts] = useState(0)

  const mrRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const speechRef = useRef<ReciteSession | null>(null)
  const finalizingRef = useRef(false)
  const wordsRef = useRef(words)
  const midCheckRef = useRef<number | null>(null)
  const midCheckingRef = useRef(false)
  const localCheckRef = useRef<number | null>(null)
  const localCheckingRef = useRef(false)
  useEffect(() => { wordsRef.current = words }, [words])
  useEffect(() => onLocalAsrStatus((s) => setLocalAsrStatus(s)), [])

  // Check whether optional higher-accuracy server ASR is configured.
  useEffect(() => {
    let alive = true
    apiGet<{ available?: boolean }>('/recite/verify')
      .then((d) => { if (alive) setServerAsr(!!d?.available) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
  }, [])

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  // stop everything if the panel unmounts mid-take
  useEffect(() => {
    return () => {
      clearTimer()
      if (midCheckRef.current) window.clearInterval(midCheckRef.current)
      if (localCheckRef.current) window.clearInterval(localCheckRef.current)
      try {
        mrRef.current?.stop()
      } catch {
        /* already stopped */
      }
      speechRef.current?.abort()
      cleanupStream()
      if (takeUrl) URL.revokeObjectURL(takeUrl)
    }
  }, [clearTimer, cleanupStream])

  function startTimer() {
    setSecs(0)
    clearTimer()
    timerRef.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
  }

  function beginRecorder(withVerify: boolean) {
    chunksRef.current = []
    const mr = new MediaRecorder(streamRef.current!)
    mr.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
    }
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (blob.size > 0) {
        setTakeBlob(blob)
        setTakeUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return URL.createObjectURL(blob)
        })
      }
      cleanupStream()
    }
    mrRef.current = mr
    mr.start(250)
    startTimer()
    setPhase(withVerify ? 'recording-verify' : 'recording')
  }

  async function record() {
    if (phase !== 'idle' && phase !== 'done') return
    setResult(null)
    setPartial('')
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast.error('Recording is not supported in this browser/context. Use a modern browser over HTTPS.')
      return
    }
    if (typeof MediaRecorder === 'undefined') {
      toast.error('Audio recording is not supported in this browser.')
      return
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      beginRecorder(false)
    } catch (err) {
      console.warn('[ReciteCheck] record failed', err)
      toast.error('Microphone permission is needed to record your recitation')
      cleanupStream()
    }
  }

  function clearMidCheck() {
    if (midCheckRef.current) { window.clearInterval(midCheckRef.current); midCheckRef.current = null }
    midCheckingRef.current = false
  }
  function clearLocalCheck() {
    if (localCheckRef.current) { window.clearInterval(localCheckRef.current); localCheckRef.current = null }
    localCheckingRef.current = false
  }

  async function stopRecorder(): Promise<Blob | null> {
    clearTimer()
    clearMidCheck()
    clearLocalCheck()
    const mr = mrRef.current
    mrRef.current = null
    const blob = new Blob(chunksRef.current, { type: mr?.mimeType || 'audio/webm' })
    if (mr && mr.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        mr.onstop = () => {
          const final = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
          if (final.size > 0) {
            setTakeBlob(final)
            setTakeUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev)
              return URL.createObjectURL(final)
            })
          }
          cleanupStream()
          resolve()
        }
        try { mr.stop() } catch { resolve() }
      })
    } else {
      cleanupStream()
    }
    setPhase('done')
    return blob.size > 0 ? blob : null
  }

  async function applyScore(score: ReciteScore) {
    setResult(score)
    setAttempts((a) => a + 1)
    onResult?.(score)
    if (score.passed) toast.success('Tally ✓ — every word correct, masha Allah!')
    else if (score.transcript || score.mode === 'guided') {
      toast.error(`Not quite tally — ${score.mistakes} word${score.mistakes === 1 ? '' : 's'} flagged. Recite again.`)
    } else toast.error('Nothing was heard — try again closer to the microphone')
  }

  async function tryServerAsr(blob: Blob | null, silent = false): Promise<boolean> {
    if (!serverAsr || !blob || !surahId || !ayahNumber) return false
    if (!silent) setPhase('scoring')
    try {
      const form = new FormData()
      form.append('audio', blob, 'recitation.webm')
      form.append('surahId', String(surahId))
      form.append('ayahNumber', String(ayahNumber))
      const res = await fetch('/api/recite/verify', { method: 'POST', body: form, credentials: 'same-origin' })
      if (!res.ok) {
        // 402/401/403/503 means server ASR is not usable now (no credits/key) — stop retrying.
        if ([401, 402, 403, 503].includes(res.status)) setServerAsr(false)
        return false
      }
      const json = await res.json()
      if (!json?.ok || !json?.data?.words) return false
      await applyScore(json.data as ReciteScore)
      return true
    } catch {
      return false
    }
  }

  function startLocalMidChecks() {
    clearLocalCheck()
    // Kick off model load in background (cached after first download).
    void ensureLocalAsr().catch((e) => console.warn('[ReciteCheck] local ASR load failed', e))
    localCheckRef.current = window.setInterval(async () => {
      if (localCheckingRef.current || finalizingRef.current) return
      const mr = mrRef.current
      if (!mr || mr.state === 'inactive') return
      const snap = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (snap.size < 6000) return
      localCheckingRef.current = true
      try {
        const transcript = await transcribeLocal(snap, 'arabic')
        if (!transcript || !transcript.trim()) return
        setPartial(transcript)
        const live = scoreRecitation(wordsRef.current, transcript, 'speech')
        if (live.passed && !finalizingRef.current) {
          finalizingRef.current = true
          clearLocalCheck()
          clearMidCheck()
          const session = speechRef.current
          speechRef.current = null
          try { if (session) await session.stop() } catch {}
          await stopRecorder()
          await applyScore(live)
          finalizingRef.current = false
        } else {
          setResult((prev) => (prev?.passed ? prev : live))
        }
      } catch (e) {
        console.warn('[ReciteCheck] local ASR check failed', e)
      } finally {
        localCheckingRef.current = false
      }
    }, 7000)
  }

  function startServerMidChecks() {
    clearMidCheck()
    midCheckRef.current = window.setInterval(async () => {
      if (midCheckingRef.current || finalizingRef.current) return
      const mr = mrRef.current
      if (!mr || mr.state === 'inactive') return
      const snap = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (snap.size < 4000) return // wait for real audio
      midCheckingRef.current = true
      try {
        const form = new FormData()
        form.append('audio', snap, 'recitation.webm')
        form.append('surahId', String(surahId))
        form.append('ayahNumber', String(ayahNumber))
        const res = await fetch('/api/recite/verify', { method: 'POST', body: form, credentials: 'same-origin' })
        if (!res.ok) {
          if ([401,402,403,503].includes(res.status)) { setServerAsr(false); clearMidCheck() }
          return
        }
        const json = await res.json()
        const data = json?.data as (ReciteScore & { transcript?: string }) | undefined
        if (!json?.ok || !data?.words) return
        if (typeof data.transcript === 'string') setPartial(data.transcript)
        // Live server result: show flags immediately.
        const live: ReciteScore = { ...data, mode: data.mode || 'server' }
        if (live.passed && !finalizingRef.current) {
          finalizingRef.current = true
          clearMidCheck()
          await stopRecorder()
          await applyScore(live)
          finalizingRef.current = false
        } else {
          // show live non-passing flags without finalizing
          setResult((prev) => (prev?.passed ? prev : live))
        }
      } catch {
        /* next tick will retry */
      } finally {
        midCheckingRef.current = false
      }
      }, 5000)
  }

  /** Verify = record + (server ASR or live speech) aligned word-by-word. */
  async function verify() {
    if (phase !== 'idle' && phase !== 'done') return
    setResult(null)
    setPartial('')
    setGuidedMissed(new Set())
    setGuidedOpen(false)
    if (!supported && !serverAsr) {
      startGuidedLive()
      return
    }
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startGuidedLive()
      toast('Live speech check unavailable here — use manual word-by-word check below.')
      return
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (supported) {
        let speechFailed = false
        const session = startSpeechSession(
          (t) => {
            setPartial(t)
            // Immediate live check: auto-finalise as soon as every word is correct.
            if (!finalizingRef.current && t.trim()) {
              const live = scoreRecitation(wordsRef.current, t, 'speech')
              if (live.passed) {
                finalizingRef.current = true
                void (async () => {
                  try {
                    speechRef.current = null
                    await session.stop()
                    await stopRecorder()
                    await applyScore(live)
                  } finally {
                    finalizingRef.current = false
                  }
                })()
              }
            }
          },
          (m, fatal) => {
            if (fatal) {
              speechFailed = true
              // Keep recording; server mid-checks or guided fallback will handle it.
              toast.error(m)
            } else {
              // non-fatal hiccup (no-speech/network blip) — don't spam
              console.warn('[ReciteCheck] speech:', m)
            }
          },
          wordsRef.current,
        )
        speechRef.current = session
        await session.start()
        beginRecorder(true)
      } else {
        // server ASR only: record locally, transcribe on stop (and live mid-checks).
        beginRecorder(true)
      }
      // Local in-browser Whisper ASR (no API key) — reliable fallback for live checking.
      startLocalMidChecks()
      if (serverAsr && surahId && ayahNumber) startServerMidChecks()
    } catch (err) {
      console.warn('[ReciteCheck] verify failed', err)
      cleanupStream()
      clearMidCheck()
      speechRef.current = null
      setGuidedOpen(true)
      toast.error('Could not start live verification. You can use guided self-check instead.')
    }
  }

  async function stopAndScore() {
    if (finalizingRef.current) return
    const session = speechRef.current
    speechRef.current = null
    const blob = await stopRecorder()
    // Prefer server ASR result when available (more accurate for Arabic Qur'an).
    const serverScore = await tryServerAsr(blob)
    if (serverScore) return

    let transcript = ''
    if (session) {
      transcript = await session.stop()
    }

    if (transcript.trim()) {
      await applyScore(scoreRecitation(words, transcript, 'speech'))
      return
    }

    // Fallback: local in-browser Whisper (no API key). Works regardless of Web Speech.
    if (blob && blob.size > 4000) {
      try {
        setPhase('scoring')
        const local = await transcribeLocal(blob, 'arabic')
        if (local && local.trim()) {
          await applyScore(scoreRecitation(words, local, 'speech'))
          return
        }
      } catch (e) {
        console.warn('[ReciteCheck] local ASR final check failed', e)
      }
    }

    // Last resort: manual word-by-word check (keeps recording).
    setPhase('done')
    setResult(null)
    startGuidedLive()
    toast.error('Could not auto-detect speech clearly. Your recording is saved — try again (local checker will retry) or tap Word-by-word check.')
  }

  function startGuidedLive() {
    setGuidedMissed(new Set())
    setGuidedMarks({})
    setGuidedPos(0)
    setResult(null)
    setPartial('')
    setGuidedOpen(true)
  }

  async function switchToGuidedLive() {
    // Stop auto-listening but keep any recording/take; then enter manual live check.
    const session = speechRef.current
    speechRef.current = null
    try { if (session) await session.stop() } catch {}
    try { await stopRecorder() } catch {}
    clearMidCheck()
    startGuidedLive()
    toast('Manual word-by-word check: tap each word as you recite it.')
  }

  function markGuided(idx: number, verdict: 'correct' | 'wrong') {
    setGuidedMarks((prev) => {
      const next = { ...prev, [idx]: verdict }
      return next
    })
    setGuidedPos((p) => {
      // advance to next unmarked word
      let n = idx + 1
      while (n < words.length && guidedMarks[n]) n++
      return Math.min(n, words.length)
    })
  }

  function finishGuidedLive() {
    const score = scoreRecitation(words, '', 'guided')
    const marked: ReciteScore['words'] = score.words.map((w, i) => {
      const m = guidedMarks[i]
      if (m === 'wrong') return { ...w, verdict: 'wrong' as const, heard: '(marked wrong)' }
      if (m === 'correct') return { ...w, verdict: 'correct' as const }
      return { ...w, verdict: 'skipped' as const }
    })
    const mistakes = marked.filter((w) => w.verdict !== 'correct').length
    const passed = mistakes === 0
    const final: ReciteScore = {
      ...score,
      words: marked,
      score: marked.length ? (marked.length - mistakes) / marked.length : 1,
      mistakes,
      wrongCount: marked.filter((w) => w.verdict === 'wrong').length,
      skippedCount: marked.filter((w) => w.verdict === 'skipped').length,
      passed,
      transcript: '[manual word-by-word check]',
      mode: 'guided',
    }
    setResult(final)
    setGuidedOpen(false)
    setAttempts((a) => a + 1)
    onResult?.(final)
    if (passed) toast.success('Tally ✓ — every word marked correct, masha Allah!')
    else toast.error(`Not quite tally — ${mistakes} word${mistakes === 1 ? '' : 's'} to revisit.`)
  }

  function scoreGuided() {
    finishGuidedLive()
  }

  function reset() {
    setResult(null)
    setTakeUrl(null)
    setTakeBlob(null)
    setPartial('')
    setGuidedMissed(new Set())
    setGuidedMarks({})
    setGuidedPos(0)
    setGuidedOpen(false)
    setPhase('idle')
  }

  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  // Live in-progress check: show the Arabic text with live flags as they recite.
  const liveScore = phase === 'recording-verify' && partial.trim()
    ? scoreRecitation(words, partial, 'speech')
    : null
  const isListening = phase === 'recording-verify' || phase === 'scoring'
  const canRetry = (phase === 'idle' || phase === 'done') && !guidedOpen
  const guidedLiveResult: ReciteScore | null = guidedOpen ? {
    words: words.map((w, i) => ({
      word: w,
      verdict: guidedMarks[i] === 'correct' ? 'correct' : guidedMarks[i] === 'wrong' ? 'wrong' : (i < guidedPos ? 'skipped' : (undefined as any)),
      heard: guidedMarks[i] === 'wrong' ? '(marked)' : undefined,
    })),
    score: words.length ? Object.values(guidedMarks).filter(v => v === 'correct').length / words.length : 1,
    mistakes: Object.values(guidedMarks).filter(v => v !== 'correct').length + Math.max(0, words.length - Object.keys(guidedMarks).length),
    wrongCount: Object.values(guidedMarks).filter(v => v === 'wrong').length,
    skippedCount: words.length - Object.keys(guidedMarks).length,
    extraHeardCount: 0,
    passed: words.length > 0 && Object.keys(guidedMarks).length === words.length && Object.values(guidedMarks).every(v => v === 'correct'),
    transcript: '[manual word-by-word check]',
    mode: 'guided',
  } : null
  const liveResult = phase === 'recording-verify' ? (result ?? liveScore) : result
  const shownVerdicts = (guidedOpen ? guidedLiveResult?.words : liveResult?.words) ?? null
  const liveCorrect = (guidedOpen ? guidedLiveResult?.words : liveResult?.words)?.filter((w) => w.verdict === 'correct').length ?? 0
  const liveTotal = words.length

  return (
    <div className="rounded-xl border bg-muted/30 p-3 space-y-3" data-testid="recite-check">
      {/* Arabic follow-along text with live per-word tally flags */}
      <div className="rounded-xl border bg-background/60 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Arabic · follow along as you recite</span>
          <div className="flex items-center gap-1.5">
            {isListening && <Badge variant="outline" className="border-destructive/50 text-destructive text-[10px]">● Listening live</Badge>}
            {phase === 'recording-verify' && localAsrStatus === 'loading' && <Badge variant="outline" className="text-[10px]">Loading local checker…</Badge>}
            {phase === 'recording-verify' && localAsrStatus === 'ready' && <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">Local checker ready</Badge>}
            {guidedOpen && (
              <Badge variant="outline" className="border-primary/50 text-primary text-[10px]">Manual word-by-word check</Badge>
            )}
            {liveResult && phase === 'recording-verify' && !guidedOpen && (
              <Badge variant="outline" className={cn('text-[11px]', liveResult.passed ? 'border-primary/60 text-primary bg-primary/10' : 'border-amber-500/60 text-amber-700 dark:text-amber-300 bg-amber-500/10')}>
                {liveResult.passed ? '✅ Tally' : `Live: ${liveCorrect}/${liveTotal} correct`}
              </Badge>
            )}
            {guidedOpen && (
              <Badge variant="outline" className={cn('text-[11px]', guidedLiveResult?.passed ? 'border-primary/60 text-primary bg-primary/10' : 'border-amber-500/60 text-amber-700 dark:text-amber-300 bg-amber-500/10')}>
                {guidedLiveResult?.passed ? '✅ Tally' : `${Object.keys(guidedMarks).length}/${liveTotal} marked`}
              </Badge>
            )}
            {result && phase !== 'recording-verify' && !guidedOpen && (
              <Badge variant="outline" className={cn('text-[11px]', result.passed ? 'border-primary/60 text-primary bg-primary/10' : 'border-destructive/60 text-destructive bg-destructive/10')}>
                {result.passed ? '✅ Tally — every word correct' : `⚠️ Not tally · ${result.mistakes} flagged`}
              </Badge>
            )}
          </div>
        </div>
        <div dir="rtl" className="flex flex-wrap gap-1.5 leading-loose">
          {words.map((w, i) => {
            const v = shownVerdicts?.[i]?.verdict
            const heard = shownVerdicts?.[i]?.heard
            const nextIdx = shownVerdicts ? shownVerdicts.findIndex((x) => x.verdict !== 'correct') : -1
            const isCurrent = (isListening && nextIdx === i) || (guidedOpen && guidedPos === i && !guidedMarks[i])
            return (
              <button
                type="button"
                key={i}
                onClick={() => { if (guidedOpen) markGuided(i, guidedMarks[i] === 'correct' ? 'wrong' : 'correct') }}
                title={guidedOpen ? 'Tap to mark correct/wrong' : (v === 'skipped' ? 'Not heard / skipped — recite this word' : v === 'wrong' ? `Heard instead: ${heard ?? 'different word'} — recite this word again` : v === 'correct' ? `Heard: ${heard ?? w}` : undefined)}
                className={cn(
                  'quran-text font-scheherazade text-xl sm:text-2xl rounded-md px-1 transition-colors',
                  v === 'correct' && 'bg-primary/15 text-primary',
                  v === 'wrong' && 'bg-destructive/20 text-destructive underline decoration-wavy',
                  v === 'skipped' && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                  isCurrent && 'ring-2 ring-primary/60 ring-offset-1 ring-offset-background',
                  guidedOpen && 'cursor-pointer hover:bg-muted/60',
                )}
              >
                {w}
              </button>
            )
          })}
        </div>
        {(shownVerdicts?.some((w) => w.verdict !== 'correct')) && (
          <p className="text-[10px] text-muted-foreground">
            <span className="text-primary">● right</span> · <span className="text-destructive">〰 wrong</span> · <span className="text-amber-600">● not heard</span>
            {result && !result.passed && ' — recite the highlighted words again until every word is right.'}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={onPlayReference}>▶ Play the reciter</Button>
        {canRetry && (
          <>
            <Button size="sm" onClick={verify}>
              {attempts > 0 ? '🎙 Recite again (live check)' : supported ? '🎙 Recite & check live' : serverAsr ? '🎙 Record & check live' : '🧮 Self-check words'}
            </Button>
            <Button size="sm" variant="outline" onClick={startGuidedLive}>Word-by-word check</Button>
            <Button size="sm" variant="ghost" onClick={record}>● Record only</Button>
          </>
        )}
        {(phase === 'recording' || phase === 'recording-verify') && (
          <Button size="sm" variant="destructive" onClick={phase === 'recording' ? stopRecorder : stopAndScore}>
            ■ Stop ({timer}) &amp; check
          </Button>
        )}
        {phase === 'recording-verify' && (
          <Button size="sm" variant="outline" onClick={() => void switchToGuidedLive()}>Manual word-by-word check</Button>
        )}
        {phase === 'scoring' && <span className="text-xs text-muted-foreground">Checking every word…</span>}
        {phase === 'done' && result && !result.passed && (
          <Button size="sm" variant="outline" className="border-destructive/50 text-destructive" onClick={verify}>↺ Try again</Button>
        )}
        {phase === 'done' && result && (
          <Button size="sm" variant="ghost" onClick={reset}>Reset</Button>
        )}
        <span className="text-[11px] text-muted-foreground ml-auto">{label}</span>
      </div>

      {phase === 'recording' && <p className="text-xs text-destructive">Recording… recite now, then stop.</p>}
      {phase === 'recording-verify' && (
        <div className="text-xs space-y-1">
          <p className="text-destructive">Recording &amp; listening live… recite the Arabic above. Words turn green when correct, red when wrong.</p>
          {!partial && !liveResult && (
            <p className="text-muted-foreground">
              {localAsrStatus === 'loading'
                ? 'Loading local speech engine (first time only, then cached)… keep reciting.'
                : localAsrStatus === 'ready'
                  ? 'Local speech engine ready — listening/checking… keep reciting.'
                  : localAsrStatus === 'error'
                    ? 'Local speech engine unavailable — trying browser speech. Keep reciting or use word-by-word check.'
                    : 'Listening for Arabic words… keep reciting clearly near the mic.'}
            </p>
          )}
          {liveResult && !liveResult.passed && liveResult.mistakes > 0 && (
            <p className="text-amber-700 dark:text-amber-300">
              Repeat the highlighted word{liveResult.mistakes === 1 ? '' : 's'} until it turns green.
              {(() => { const bad = liveResult.words.find((w) => w.verdict !== 'correct'); return bad ? ` Next: “${bad.word}”` : '' })()}
            </p>
          )}
          {liveResult?.passed && <p className="text-primary font-medium">All words correct — finalising…</p>}
          {partial && <p className="text-muted-foreground">Heard so far: {partial}</p>}
        </div>
      )}

      {takeUrl && (
        <div className="flex items-center gap-2.5">
          <audio controls src={takeUrl} className="h-9 flex-1 min-w-0" />
          <span className="text-[10px] text-muted-foreground shrink-0">your take · stays on this device</span>
        </div>
      )}

      {guidedOpen && (
        <div className="space-y-2 rounded-lg border bg-background/60 p-3">
          <p className="text-xs text-muted-foreground">Recite the ayah aloud. Tap each word as you say it to mark it <span className="text-primary font-medium">correct</span>. Use “Wrong/missed” for the current word if you stumble. This works even when microphone auto-detection is unavailable.</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => markGuided(Math.min(guidedPos, words.length - 1), 'correct')} disabled={guidedPos >= words.length}>✓ Correct (next)</Button>
            <Button size="sm" variant="outline" className="border-destructive/40 text-destructive" onClick={() => markGuided(Math.min(guidedPos, words.length - 1), 'wrong')} disabled={guidedPos >= words.length}>✗ Wrong / missed</Button>
            <Button size="sm" variant="ghost" onClick={startGuidedLive}>↺ Reset marks</Button>
            <Button size="sm" variant="default" onClick={finishGuidedLive} className="ml-auto">🧮 Finish check</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">Current word: <span className="font-medium text-foreground">{words[Math.min(guidedPos, words.length - 1)] ?? '—'}</span> ({Math.min(guidedPos + 1, words.length)}/{words.length})</p>
        </div>
      )}

      {result && !guidedOpen && (
        <div className="space-y-1.5 rounded-lg border bg-background/60 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={cn(result.passed ? 'border-primary/50 text-primary' : 'border-destructive/50 text-destructive')}>
              {Math.round(result.score * 100)}% words correct
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {result.mode === 'server' ? 'verified by Arabic speech transcription' : result.mode === 'speech' ? 'verified by live speech check' : 'self-checked'}
            </Badge>
            {result.wrongCount > 0 && <span className="text-[11px] text-destructive">{result.wrongCount} misread</span>}
            {result.skippedCount > 0 && <span className="text-[11px] text-amber-600">{result.skippedCount} skipped</span>}
          </div>
          {result.transcript && <p className="text-[11px] text-muted-foreground">Heard: {result.transcript}</p>}
          <p className="text-[10px] text-muted-foreground">
            This check confirms word order and presence. Beauty of tajweed is refined with a teacher — recite it for someone qualified when you can.
          </p>
        </div>
      )}
      {required && !result?.passed && (
        <p className="text-[11px] text-muted-foreground">
          A complete tally is needed to continue — retry as many times as you like.
        </p>
      )}
    </div>
  )
}
