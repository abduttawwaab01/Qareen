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
import { ensureLocalAsr, transcribeLocal, transcribePCM, getLocalAsrStatus, onLocalAsrStatus, type LocalAsrStatus } from '@/lib/local-asr'
import { ensureQuranLab, startQuranLabTake, quranLabConfigured, getQuranLabStatus, onQuranLabStatus, type QuranLabStatus, type QuranLabTake } from '@/lib/quranlab-asr'

type Phase = 'idle' | 'recording-verify' | 'scoring' | 'done'

function cleanTranscriptForDisplay(text: string): string {
  const t = (text || '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return ''
  const arabic = (t.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length
  const latin = (t.match(/[A-Za-z]/g) || []).length
  // Hide mostly-Latin junk (e.g. wrong-language Web Speech output).
  if (latin > 0 && arabic === 0) return ''
  // If mixed, keep Arabic-script words and normal punctuation.
  if (latin > 0 && arabic > 0) {
    return t
      .split(/\s+/)
      .filter((w) => /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(w) || /^[0-9،؟.!:؛\-]+$/.test(w))
      .join(' ')
      .trim()
  }
  return t
}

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
  const [quranLabStatus, setQuranLabStatus] = useState<QuranLabStatus>(getQuranLabStatus().status)
  const [micLevel, setMicLevel] = useState(0)
  const [statusNote, setStatusNote] = useState('')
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
  const audioCtxRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const pcmChunksRef = useRef<Float32Array[]>([])
  const pcmRateRef = useRef(16000)
  const lastLocalTextRef = useRef('')
  const quranLabTakeRef = useRef<QuranLabTake | null>(null)
  const quranLabTextRef = useRef('')
  const quranLabWantedRef = useRef(false)
  useEffect(() => { wordsRef.current = words }, [words])
  useEffect(() => { return onLocalAsrStatus((s) => setLocalAsrStatus(s)) }, [])
  useEffect(() => { return onQuranLabStatus((s) => setQuranLabStatus(s)) }, [])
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

  // Preload Quran Lab model when configured (Quran-specific recogniser).
  useEffect(() => {
    if (!quranLabConfigured()) return
    void ensureQuranLab().catch(() => {})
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
    try { processorRef.current?.disconnect() } catch {}
    try { sourceRef.current?.disconnect() } catch {}
    processorRef.current = null
    sourceRef.current = null
    if (audioCtxRef.current) { try { void audioCtxRef.current.close() } catch {} audioCtxRef.current = null }
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setMicLevel(0)
  }, [])

  useEffect(() => {
    return () => {
      clearTimer(); clearMidCheck(); clearLocalCheck()
      try { mrRef.current?.stop() } catch { /* already stopped */ }
      speechRef.current?.abort()
      quranLabWantedRef.current = false
      const ql = quranLabTakeRef.current; quranLabTakeRef.current = null
      if (ql) void ql.cancel()
      cleanupStream()
      if (takeUrl) URL.revokeObjectURL(takeUrl)
    }
  }, [clearTimer, clearMidCheck, clearLocalCheck, cleanupStream])

  function startTimer() {
    setSecs(0)
    clearTimer()
    timerRef.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
  }

  function downsampleTo16k(input: Float32Array, rate: number): Float32Array {
    if (rate === 16000) return input.slice()
    const ratio = rate / 16000
    const outLen = Math.floor(input.length / ratio)
    const out = new Float32Array(outLen)
    for (let i = 0; i < outLen; i++) {
      const src = i * ratio
      const lo = Math.floor(src)
      const hi = Math.min(lo + 1, input.length - 1)
      const t = src - lo
      out[i] = input[lo] * (1 - t) + input[hi] * t
    }
    return out
  }

  function startPcmCapture(stream: MediaStream) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new AudioCtx()
      audioCtxRef.current = ctx
      pcmRateRef.current = ctx.sampleRate || 16000
      pcmChunksRef.current = []
      const source = ctx.createMediaStreamSource(stream)
      sourceRef.current = source
      const processor = ctx.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor
      processor.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0)
        // copy chunk for local whisper / final merge
        const copy = new Float32Array(input)
        pcmChunksRef.current.push(copy)
        // simple RMS for mic meter
        let sum = 0
        for (let i = 0; i < input.length; i += 8) { const v = input[i]; sum += v * v }
        const rms = Math.sqrt(sum / Math.max(1, Math.floor(input.length / 8)))
        setMicLevel(Math.min(1, rms * 8))
        // Stream 16k PCM to Quran Lab engine when active.
        const take = quranLabTakeRef.current
        if (take) {
          try { take.pushPcm(downsampleTo16k(copy, pcmRateRef.current)) } catch {}
        }
      }
      source.connect(processor)
      // ScriptProcessor needs destination connection in some browsers.
      const mute = ctx.createGain(); mute.gain.value = 0
      processor.connect(mute); mute.connect(ctx.destination)
      // Resume if suspended (mobile gesture policy).
      void ctx.resume().catch(() => {})
    } catch (e) {
      console.warn('[ReciteCheck] PCM capture unavailable', e)
    }
  }

  function mergedPcm(maxSeconds = 45): Float32Array | null {
    const chunks = pcmChunksRef.current
    if (!chunks.length) return null
    const total = chunks.reduce((n, c) => n + c.length, 0)
    if (total < 1600) return null
    const rate = pcmRateRef.current || 16000
    const maxSamples = Math.floor(maxSeconds * rate)
    const take = Math.min(total, maxSamples)
    const start = total - take
    const out = new Float32Array(take)
    let offset = 0
    let written = 0
    for (const c of chunks) {
      const next = offset + c.length
      if (next <= start) { offset = next; continue }
      const from = Math.max(0, start - offset)
      const to = Math.min(c.length, start + take - offset)
      if (to > from) {
        out.set(c.subarray(from, to), written)
        written += to - from
      }
      offset = next
      if (written >= take) break
    }
    if (written < 1600) return null
    // downsample to 16k for whisper
    if (rate === 16000) return out
    const ratio = rate / 16000
    const outLen = Math.floor(out.length / ratio)
    const ds = new Float32Array(outLen)
    for (let i = 0; i < outLen; i++) {
      const src = i * ratio
      const lo = Math.floor(src)
      const hi = Math.min(lo + 1, out.length - 1)
      const t = src - lo
      ds[i] = out[lo] * (1 - t) + out[hi] * t
    }
    return ds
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
    setStatusNote('')
    pcmChunksRef.current = []
    lastLocalTextRef.current = ''
    quranLabWantedRef.current = false
    const oldTake = quranLabTakeRef.current; quranLabTakeRef.current = null
    if (oldTake) void oldTake.cancel()
    quranLabTextRef.current = ''
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPhase('idle')
      toast.error('Recording is not supported here. Use Chrome/Edge over HTTPS with a microphone.')
      return
    }
    setPhase('recording-verify')
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      startPcmCapture(streamRef.current)
      // Quran Lab (Quran-specific, best when configured) — starts async and
      // receives buffered PCM once ready.
      if (quranLabConfigured()) void startQuranLabEngine()
      if (supported) {
        // No expectedWords here — the verse is hidden, so dictation is honest.
        const session = startSpeechSession((t) => setSpeechText(t), (m, fatal) => {
          if (fatal) toast.error(m)
          else { console.warn('[ReciteCheck] speech:', m); setStatusNote(m) }
        })
        speechRef.current = session
        try { await session.start() } catch (e) { console.warn('[ReciteCheck] speech start failed', e) }
      }
      beginRecorder()
      startLocalMidChecks()
      if (serverAsr && surahId && ayahNumber) startServerMidChecks()
      if (!quranLabConfigured()) setStatusNote('')
    } catch {
      cleanupStream()
      setPhase('idle')
      toast.error('Microphone permission is needed to recite. Please allow the mic and try again.')
    }
  }

  async function startQuranLabEngine() {
    if (!quranLabConfigured()) return
    quranLabWantedRef.current = true
    quranLabTextRef.current = ''
    try {
      setStatusNote('Loading Quran recitation checker…')
      const take = await startQuranLabTake((text) => {
        quranLabTextRef.current = text
        setLocalText(text)
      })
      // If verification was cancelled before model loaded, discard.
      if (!quranLabWantedRef.current) { await take.cancel(); return }
      quranLabTakeRef.current = take
      // Flush buffered PCM so early recitation isn't lost.
      const rate = pcmRateRef.current || 16000
      for (const chunk of pcmChunksRef.current) {
        try { take.pushPcm(downsampleTo16k(chunk, rate)) } catch {}
      }
      setStatusNote('')
    } catch (e) {
      console.warn('[ReciteCheck] Quran Lab engine unavailable', e)
      // Fall back silently to local/Web Speech engines.
    }
  }

  function startLocalMidChecks() {
    clearLocalCheck()
    lastLocalTextRef.current = ''
    const runCheck = async () => {
      if (localCheckingRef.current || finalizingRef.current) return
      // Skip local-whisper polling when Quran Lab is actively producing text.
      if (quranLabTakeRef.current && quranLabTextRef.current.trim()) return
      const pcm = mergedPcm(30)
      if (!pcm || pcm.length < 16000 * 2) return // need at least ~2s of audio
      localCheckingRef.current = true
      try {
        setStatusNote('Checking your recitation…')
        const transcript = (await transcribePCM(pcm, 'ar')).trim()
        if (transcript) {
          lastLocalTextRef.current = transcript
          setLocalText(transcript)
          setStatusNote('')
        }
      } catch (e) {
        console.warn('[ReciteCheck] local ASR check failed', e)
      } finally {
        localCheckingRef.current = false
      }
    }
    void ensureLocalAsr()
      .then(() => { void runCheck() })
      .catch((e) => {
        console.warn('[ReciteCheck] local ASR load failed', e)
        setStatusNote('Local checker could not load. Browser speech will still be used if available.')
      })
    localCheckRef.current = window.setInterval(() => { void runCheck() }, 5000)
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
    finalizingRef.current = true
    setStatusNote('Checking your recitation…')
    const session = speechRef.current
    speechRef.current = null
    const pcm = mergedPcm(60)
    const blob = await stopRecorder()

    // 1) Quran Lab (Quran-specific recogniser) — best signal when configured.
    let quranLabTranscript = quranLabTextRef.current.trim()
    const qlTake = quranLabTakeRef.current
    quranLabTakeRef.current = null
    quranLabWantedRef.current = false
    if (qlTake) {
      try {
        const t = (await qlTake.finish()).trim()
        if (t) quranLabTranscript = t
      } catch (e) {
        console.warn('[ReciteCheck] Quran Lab finish failed', e)
      }
    }
    if (quranLabTranscript) setLocalText(quranLabTranscript)

    // 2) Server ASR (optional) — only used when Quran Lab didn't produce a result.
    if (!quranLabTranscript && await tryServerAsr(blob)) { finalizingRef.current = false; setStatusNote(''); return }

    // 3) Browser Web Speech transcript (live dictation).
    const speechTranscript = (await session?.stop() || '').trim()
    if (speechTranscript) setSpeechText(speechTranscript)

    // 4) Local Qur'an-tuned Whisper on raw PCM (offline fallback).
    let localTranscript = lastLocalTextRef.current.trim()
    if (!quranLabTranscript && pcm && pcm.length >= 16000) {
      try {
        localTranscript = (await transcribePCM(pcm, 'ar')).trim() || localTranscript
        if (localTranscript) setLocalText(localTranscript)
      } catch (e) {
        console.warn('[ReciteCheck] local ASR final check failed', e)
        if (!localTranscript && blob && blob.size > 4000) {
          try { localTranscript = (await transcribeLocal(blob, 'ar')).trim() } catch {}
        }
      }
    }

    // Pick the transcript that best matches the expected ayah.
    // Prefer Quran Lab (Quran-specific) on tie.
    const candidates = [quranLabTranscript, localTranscript, speechTranscript].filter((t) => t && normalizeForRecitation(t).length > 0)
    let chosen = ''
    if (candidates.length === 1) chosen = candidates[0]
    else if (candidates.length > 1) {
      chosen = candidates.sort((a, b) => {
        const sa = scoreRecitation(wordsRef.current, a, 'speech')
        const sb = scoreRecitation(wordsRef.current, b, 'speech')
        return (sb.score - sa.score) || (sa.mistakes - sb.mistakes)
      })[0]
      const best = scoreRecitation(wordsRef.current, chosen, 'speech')
      const qlScore = quranLabTranscript ? scoreRecitation(wordsRef.current, quranLabTranscript, 'speech') : null
      if (qlScore && qlScore.score === best.score && qlScore.mistakes === best.mistakes) chosen = quranLabTranscript
    }

    setFinalTranscript(chosen)
    setStatusNote('')
    finalizingRef.current = false
    applyScore(scoreRecitation(wordsRef.current, chosen, 'speech'))
  }

  function reset() {
    quranLabWantedRef.current = false
    const take = quranLabTakeRef.current; quranLabTakeRef.current = null
    if (take) void take.cancel()
    quranLabTextRef.current = ''
    setResult(null); setTakeUrl(null); setTakeBlob(null)
    setSpeechText(''); setLocalText(''); setFinalTranscript(''); setRevealed(false)
    setStatusNote(''); setMicLevel(0)
    pcmChunksRef.current = []; lastLocalTextRef.current = ''
    setPhase('idle')
  }

  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const arabicWordCount = (s: string) => (normalizeForRecitation(s).match(/\S+/g) || []).length
  const displaySpeech = cleanTranscriptForDisplay(speechText)
  const displayLocal = cleanTranscriptForDisplay(localText)
  const displayFinal = cleanTranscriptForDisplay(finalTranscript)
  const liveText = revealed
    ? (displayFinal || displayLocal || displaySpeech)
    : (arabicWordCount(displayLocal) >= arabicWordCount(displaySpeech) ? (displayLocal || displaySpeech) : (displaySpeech || displayLocal))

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
            {phase === 'recording-verify' && quranLabConfigured() && (quranLabStatus === 'loading' || quranLabStatus === 'idle') && <Badge variant="outline" className="text-[10px]">Loading Quran checker…</Badge>}
            {quranLabConfigured() && quranLabStatus === 'ready' && <Badge variant="outline" className="text-[10px] text-primary border-primary/30">Quran checker ready</Badge>}
            {phase === 'recording-verify' && (!quranLabConfigured() || quranLabStatus === 'error' || quranLabStatus === 'unavailable') && localAsrStatus === 'loading' && <Badge variant="outline" className="text-[10px]">Loading local checker…</Badge>}
            {phase === 'recording-verify' && (!quranLabConfigured() || quranLabStatus === 'error' || quranLabStatus === 'unavailable') && localAsrStatus === 'ready' && <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">Local checker ready</Badge>}
            {result && (
              <Badge variant="outline" className={cn('text-[11px]', result.passed ? 'border-primary/60 text-primary bg-primary/10' : 'border-destructive/60 text-destructive bg-destructive/10')}>
                {result.passed ? '✅ Tally — every word correct' : `⚠️ Not tally · ${result.mistakes} flagged`}
              </Badge>
            )}
          </div>
        </div>
        <div dir="rtl" lang="ar" className="quran-text font-scheherazade text-xl sm:text-2xl leading-loose min-h-[3rem] rounded-md bg-muted/20 p-2 [unicode-bidi:embed]">
          {liveText
            ? <span className="whitespace-pre-wrap">{liveText}</span>
            : <span className="text-xs text-muted-foreground not-quran-font" dir="ltr">What you say will appear here live in Arabic…</span>}
        </div>
        {phase === 'recording-verify' && (
          <div className="space-y-1.5" dir="ltr">
            <div className="flex items-center gap-2">
              <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-primary transition-all duration-150" style={{ width: `${Math.max(4, Math.round(micLevel * 100))}%` }} />
              </div>
              <span className="text-[10px] text-muted-foreground w-14 shrink-0">{micLevel > 0.02 ? 'Mic heard' : 'Mic…'}</span>
            </div>
            {!liveText && (
              <p className="text-[11px] text-muted-foreground">
                {localAsrStatus === 'loading'
                  ? 'Loading local Qur’an speech checker (first time only, then cached)… keep reciting, your words will appear here.'
                  : localAsrStatus === 'error'
                    ? 'Local checker unavailable — using browser speech. Keep reciting clearly near the mic.'
                    : 'Recite from memory now. Your Arabic words will appear here live as you speak.'}
              </p>
            )}
            {statusNote && <p className="text-[11px] text-muted-foreground">{statusNote}</p>}
            {!quranLabConfigured() && phase === 'recording-verify' && (
              <p className="text-[11px] text-amber-700/90">Quran Lab key is not active on this deployment, so browser/local fallback is being used. Add NEXT_PUBLIC_QURANLAB_KEY in Vercel and redeploy to enable Quran-specific checking.</p>
            )}
          </div>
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
      <p className="text-[10px] text-muted-foreground">Quran text reference: <a className="underline" href="https://tanzil.net" target="_blank" rel="noreferrer">Tanzil.net</a> (used verbatim). Automatic checking assists memorisation; a qualified teacher confirms tajweed.</p>
    </div>
  )
}
