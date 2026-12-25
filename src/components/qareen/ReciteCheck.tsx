'use client'

// ReciteCheck — recite from memory, see a live Arabic transcript of what you
// actually said, then reveal the verified ayah and compare word-by-word.
//
// Flow (memorization-first):
//  1. Verse is hidden. Learner recites from memory while the mic records.
//  2. A live Arabic transcript of the learner's words appears as they recite
//     (Web Speech -> local Whisper -> server ASR fallback).
//  3. On Stop, the real ayah is revealed under the live transcript and every
//     word is compared (correct / wrong / skipped). "Tally" only when all match.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { normalizeForRecitation, scoreRecitation, speechRecognitionAvailable, startSpeechSession, type ReciteScore, type ReciteSession } from '@/lib/recite-check'
import { apiGet } from './api'
import { ensureLocalAsr, transcribeLocal, getLocalAsrStatus, onLocalAsrStatus, type LocalAsrStatus } from '@/lib/local-asr'

type Phase = 'idle' | 'recording-verify' | 'scoring' | 'done'

export function ReciteCheck({
  words,
  label,
  onPlayReference,
  surahId,
  ayahNumber,
  required = false,
  onResult,
  onActiveChange,
}: {
  words: string[]
  label: string
  onPlayReference: () => void
  surahId?: number
  ayahNumber?: number
  required?: boolean
  onResult?: (score: ReciteScore) => void
  onActiveChange?: (active: boolean) => void
}) {
  const supported = speechRecognitionAvailable()
  const [phase, setPhase] = useState<Phase>('idle')
  const [takeUrl, setTakeUrl] = useState<string | null>(null)
  const [takeBlob, setTakeBlob] = useState<Blob | null>(null)
  const [secs, setSecs] = useState(0)
  const [speechText, setSpeechText] = useState('')
  const [localText, setLocalText] = useState('')
  const [finalTranscript, setFinalTranscript] = useState('')
  const [result, setResult] = useState<ReciteScore | null>(null)
  const [revealed, setRevealed] = useState(false)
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
  // Parents hide any displayed ayah while the learner is reciting/scoring.
  const hideVerse = phase === 'recording-verify' || phase === 'scoring' || (phase === 'done' && !revealed)
  useEffect(() => {
    onActiveChange?.(hideVerse)
    return () => onActiveChange?.(false)
  }, [hideVerse, onActiveChange])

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
  const clearMidCheck = useCallback(() => {
    if (midCheckRef.current) { window.clearInterval(midCheckRef.current); midCheckRef.current = null }
    midCheckingRef.current = false
  }, [])
  const clearLocalCheck = useCallback(() => {
    if (localCheckRef.current) { window.clearInterval(localCheckRef.current); localCheckRef.current = null }
    localCheckingRef.current = false
  }, [])
  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  useEffect(() => {
    return () => {
      clearTimer(); clearMidCheck(); clearLocalCheck()
      try { mrRef.current?.stop() } catch { /* already stopped */ }
      speechRef.current?.abort()
      cleanupStream()
      if (takeUrl) URL.revokeObjectURL(takeUrl)
    }
  }, [clearTimer, clearMidCheck, clearLocalCheck, cleanupStream])

  function startTimer() {
    setSecs(0)
    clearTimer()
    timerRef.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
  }

  function beginRecorder() {
    chunksRef.current = []
    const mr = new MediaRecorder(streamRef.current!)
    mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data) }
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (blob.size > 0) {
        setTakeBlob(blob)
        setTakeUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(blob) })
      }
      cleanupStream()
    }
    mrRef.current = mr
    mr.start(250)
    startTimer()
    setPhase('recording-verify')
  }

  async function stopRecorder(): Promise<Blob | null> {
    clearTimer(); clearMidCheck(); clearLocalCheck()
    const mr = mrRef.current
    mrRef.current = null
    if (mr && mr.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        mr.onstop = () => {
          const final = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
          if (final.size > 0) {
            setTakeBlob(final)
            setTakeUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(final) })
          }
          cleanupStream()
          resolve()
        }
        try { mr.stop() } catch { resolve() }
      })
    } else cleanupStream()
    setPhase('done')
    return new Blob(chunksRef.current, { type: mr?.mimeType || 'audio/webm' })
  }

  function applyScore(score: ReciteScore) {
    setResult(score)
    setRevealed(true)
    setAttempts((a) => a + 1)
    onResult?.(score)
    if (score.passed) toast.success('Tally ✓ — every word correct, masha Allah!')
    else toast.error(`Not quite tally — ${score.mistakes} word${score.mistakes === 1 ? '' : 's'} flagged. Compare below and recite again.`)
  }

  async function tryServerAsr(blob: Blob | null): Promise<boolean> {
    if (!serverAsr || !blob || !surahId || !ayahNumber) return false
    setPhase('scoring')
    try {
      const form = new FormData()
      form.append('audio', blob, 'recitation.webm')
      form.append('surahId', String(surahId))
      form.append('ayahNumber', String(ayahNumber))
      const res = await fetch('/api/recite/verify', { method: 'POST', body: form, credentials: 'same-origin' })
      if (!res.ok) {
        if ([401,402,403,503].includes(res.status)) setServerAsr(false)
        return false
      }
      const json = await res.json()
      if (!json?.ok || !json?.data?.words) return false
      if (typeof json.data.transcript === 'string' && json.data.transcript) setFinalTranscript(json.data.transcript)
      applyScore(json.data as ReciteScore)
      return true
    } catch { return false }
  }

  /** Start memorization-first recitation: verse hidden, live transcript shown. */
  async function verify() {
    if (phase !== 'idle' && phase !== 'done') return
    setResult(null)
    setSpeechText('')
    setLocalText('')
    setFinalTranscript('')
    setRevealed(false)
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPhase('idle')
      toast.error('Recording is not supported here. Use Chrome/Edge over HTTPS with a microphone.')
      return
    }
    setPhase('recording-verify')
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (supported) {
        // No expectedWords here — the verse is hidden, so dictation is honest.
        const session = startSpeechSession((t) => setSpeechText(t), (m, fatal) => {
          if (fatal) toast.error(m)
          else console.warn('[ReciteCheck] speech:', m)
        })
        speechRef.current = session
        await session.start()
      }
      beginRecorder()
      startLocalMidChecks()
      if (serverAsr && surahId && ayahNumber) startServerMidChecks()
    } catch {
      cleanupStream()
      setPhase('idle')
      toast.error('Microphone permission is needed to recite. Please allow the mic and try again.')
    }
  }

  function startLocalMidChecks() {
    clearLocalCheck()
    void ensureLocalAsr().catch((e) => console.warn('[ReciteCheck] local ASR load failed', e))
    localCheckRef.current = window.setInterval(async () => {
      if (localCheckingRef.current || finalizingRef.current) return
      const snap = new Blob(chunksRef.current, { type: mrRef.current?.mimeType || 'audio/webm' })
      if (snap.size < 6000) return
      localCheckingRef.current = true
      try {
        const transcript = await transcribeLocal(snap, 'ar')
        if (transcript && transcript.trim()) setLocalText(transcript)
      } catch (e) { console.warn('[ReciteCheck] local ASR check failed', e) }
      finally { localCheckingRef.current = false }
    }, 7000)
  }

  function startServerMidChecks() {
    clearMidCheck()
    midCheckRef.current = window.setInterval(async () => {
      if (midCheckingRef.current || finalizingRef.current) return
      const mr = mrRef.current
      if (!mr || mr.state === 'inactive') return
      const snap = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (snap.size < 4000) return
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
        if (typeof json?.data?.transcript === 'string' && json.data.transcript) setLocalText(json.data.transcript)
      } catch { /* next tick will retry */ }
      finally { midCheckingRef.current = false }
    }, 6000)
  }

  async function stopAndScore() {
    if (finalizingRef.current) return
    const session = speechRef.current
    speechRef.current = null
    const blob = await stopRecorder()
    if (await tryServerAsr(blob)) return

    const transcript = (await session?.stop() || '').trim()
    if (transcript) setFinalTranscript(transcript)

    let chosen = transcript
    if (blob && blob.size > 4000) {
      try {
        const local = (await transcribeLocal(blob, 'ar')).trim()
        if (local) {
          setLocalText(local)
          // Qur'an-tuned local Whisper is preferred; also compare which
          // transcript matches the expected ayah better.
          if (!transcript || scoreRecitation(words, local, 'speech').score >= scoreRecitation(words, transcript, 'speech').score) {
            chosen = local
          }
        }
      } catch (e) { console.warn('[ReciteCheck] local ASR final check failed', e) }
    }

    setFinalTranscript(chosen)
    applyScore(scoreRecitation(words, chosen, 'speech'))
  }

  function reset() {
    setResult(null); setTakeUrl(null); setTakeBlob(null)
    setSpeechText(''); setLocalText(''); setFinalTranscript(''); setRevealed(false)
    setPhase('idle')
  }

  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const arabicWordCount = (s: string) => (normalizeForRecitation(s).match(/\S+/g) || []).length
  const liveText = revealed
    ? (finalTranscript || speechText || localText)
    : (arabicWordCount(localText) >= arabicWordCount(speechText) ? (localText || speechText) : speechText)

  return (
    <div className="rounded-xl border bg-muted/30 p-3 space-y-3" data-testid="recite-check">
      {/* LIVE TRANSCRIPT OF WHAT THE USER IS SAYING (before reveal verse is hidden) */}
      <div className="rounded-xl border bg-background/60 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {revealed ? 'What you recited' : 'Live transcript · recite from memory'}
          </span>
          <div className="flex items-center gap-1.5">
            {phase === 'recording-verify' && <Badge variant="outline" className="border-destructive/50 text-destructive text-[10px]">● Listening live</Badge>}
            {phase === 'recording-verify' && localAsrStatus === 'loading' && <Badge variant="outline" className="text-[10px]">Loading local checker…</Badge>}
            {phase === 'recording-verify' && localAsrStatus === 'ready' && <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">Local checker ready</Badge>}
            {result && (
              <Badge variant="outline" className={cn('text-[11px]', result.passed ? 'border-primary/60 text-primary bg-primary/10' : 'border-destructive/60 text-destructive bg-destructive/10')}>
                {result.passed ? '✅ Tally — every word correct' : `⚠️ Not tally · ${result.mistakes} flagged`}
              </Badge>
            )}
          </div>
        </div>
        <div dir="rtl" className="quran-text font-scheherazade text-xl sm:text-2xl leading-loose min-h-[3rem] rounded-md bg-muted/20 p-2">
          {liveText || <span className="text-xs text-muted-foreground not-quran-font">What you say will appear here live…</span>}
        </div>
        {phase === 'recording-verify' && !liveText && (
          <p className="text-[11px] text-muted-foreground">
            {localAsrStatus === 'loading' ? 'Loading local speech engine (first time only, then cached)… keep reciting.' : 'Speak clearly near the mic. The verse is hidden — recite from memory.'}
          </p>
        )}
      </div>

      {/* REAL AYAH REVEALED ONLY AFTER STOP, WITH WORD-BY-WORD COMPARISON */}
      {revealed && (
        <div className="rounded-xl border bg-background/60 p-3 space-y-2">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Actual ayah · comparison</div>
          <div dir="rtl" className="flex flex-wrap gap-1.5 leading-loose">
            {result?.words.map((w, i) => (
              <span
                key={i}
                title={w.verdict === 'wrong' ? `You said: ${w.heard ?? 'different word'}` : w.verdict === 'correct' ? `Heard: ${w.heard ?? w.word}` : 'Not heard'}
                className={cn(
                  'quran-text font-scheherazade text-xl sm:text-2xl rounded-md px-1',
                  w.verdict === 'correct' && 'bg-primary/15 text-primary',
                  w.verdict === 'wrong' && 'bg-destructive/20 text-destructive underline decoration-wavy',
                  w.verdict === 'skipped' && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                )}
              >
                {w.word}
              </span>
            )) ?? words.map((w, i) => <span key={i} className="quran-text font-scheherazade text-xl sm:text-2xl px-1">{w}</span>)}
          </div>
          {result && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span><span className="text-primary">● correct</span> · <span className="text-destructive">〰 wrong</span> · <span className="text-amber-600">● not heard</span></span>
              {result.wrongCount > 0 && <span className="text-destructive">{result.wrongCount} misread</span>}
              {result.skippedCount > 0 && <span className="text-amber-600">{result.skippedCount} skipped</span>}
              <span className="ml-auto">{Math.round(result.score * 100)}% words correct</span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={onPlayReference}>▶ Play the reciter</Button>
        {(phase === 'idle' || phase === 'done') && (
          <Button size="sm" onClick={verify}>
            {attempts > 0 ? '🎙 Recite again from memory' : '🎙 Recite from memory & check'}
          </Button>
        )}
        {phase === 'recording-verify' && (
          <Button size="sm" variant="destructive" onClick={stopAndScore}>■ Stop ({timer}) &amp; reveal ayah</Button>
        )}
        {phase === 'scoring' && <span className="text-xs text-muted-foreground">Comparing with the ayah…</span>}
        {phase === 'done' && (
          <Button size="sm" variant="ghost" onClick={reset}>Reset</Button>
        )}
        <span className="text-[11px] text-muted-foreground ml-auto">{label}</span>
      </div>

      {takeUrl && (
        <div className="flex items-center gap-2.5">
          <audio controls src={takeUrl} className="h-9 flex-1 min-w-0" />
          <span className="text-[10px] text-muted-foreground shrink-0">your take · stays on this device</span>
        </div>
      )}

      {required && !result?.passed && (
        <p className="text-[11px] text-muted-foreground">A complete tally is needed to continue — retry as many times as you like.</p>
      )}
    </div>
  )
}
