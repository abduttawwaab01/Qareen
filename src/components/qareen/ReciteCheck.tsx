'use client'

// ReciteCheck — recite from memory, follow the real ayah word-by-word, then
// reveal the verified ayah and see what matched.
//
// Flow (memorization-first):
//  1. The verse is hidden. Learner recites from memory while the mic records.
//  2. Live follow-along shows the actual (canonical Tanzil) Quran words as the
//     recitation is recognized — never ASR-generated/joined text. Default is
//     progressive reveal (upcoming words stay hidden) with an opt-in "Show full
//     ayah to follow along" toggle.
//  3. On Stop, the real ayah is revealed and every word is checked
//     (green = reached, no calibrated flag; red = flagged by the engine;
//     amber = not reached). Passing needs ≥80% of words correct and the last
//     word reached and unflagged; without a calibrated engine run nothing is
//     judged (every word neutral, "heard, not checked").
//
// Recognition engines (best first):
//  - Quran Lab TajweedFormer (Quran-specific, in-browser): position tracking via
//    model.reference units + decoded tokens, and correctness via the documented
//    calibrated engine (docs/engine) over session.finish() heads. Unvalidated
//    checks are labeled as not validated.
//  - Local Qur'an Whisper (in-browser), Web Speech, or optional server ASR as
//    fallbacks; fallback correctness uses Qareen's own word alignment.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { normalizeForRecitation, scoreRecitation, speechRecognitionAvailable, startSpeechSession, type ReciteScore, type ReciteSession } from '@/lib/recite-check'
import { alignWordSequence, alignTokenCursor, recitationWordsFromAyahs, recitationWordsFromTokens, scoreEngineTake } from '@/lib/recite-align'
import type { CtcHead } from '@/lib/quranlab-engine'
import { analyzeTakeOffMainThread } from '@/lib/quranlab-score-client'
import { apiGet } from './api'
import { ensureLocalAsr, transcribeLocal, transcribePCM, getLocalAsrStatus, onLocalAsrStatus, type LocalAsrStatus } from '@/lib/local-asr'
import { ensureQuranLab, startQuranLabTake, quranLabConfigured, getQuranLabStatus, onQuranLabStatus, getQuranLabReferenceUnits, getQuranLabCalibration, type QuranLabStatus, type QuranLabTake, type QuranLabReferenceUnits } from '@/lib/quranlab-asr'

type Phase = 'idle' | 'preparing' | 'recording-verify' | 'checking' | 'done'
type CombinedReference = { units: number[]; wordsPerUnit: number[]; wordCount: number }

/** Combine per-ayah Quran Lab reference units into one canonical word sequence. */
function combineReferences(refs: QuranLabReferenceUnits[]): CombinedReference {
  const units: number[] = []
  const wordsPerUnit: number[] = []
  let wordOffset = 0
  refs.forEach((r) => {
    r.units.forEach((u, i) => { units.push(u); wordsPerUnit.push((r.words[i] ?? 0) + wordOffset) })
    const count = r.words.length ? Math.max(-1, ...r.words) + 1 : (r.wordCount ?? 0)
    wordOffset += count
  })
  return { units, wordsPerUnit, wordCount: wordOffset }
}

export function ReciteCheck({
  words,
  ayat,
  label,
  onPlayReference,
  surahId,
  ayahNumber,
  required = false,
  onResult,
  onActiveChange,
}: {
  words: string[]
  /** Canonical ayah segments (preferred). When present, used for display, reference alignment, and reporting. */
  ayat?: Array<{ number: number; uthmani: string }>
  label: string
  onPlayReference: () => void
  surahId?: number
  ayahNumber?: number
  required?: boolean
  onResult?: (score: ReciteScore | null) => void
  onActiveChange?: (active: boolean) => void
}) {
  const supported = speechRecognitionAvailable()
  const [phase, setPhase] = useState<Phase>('idle')
  const [takeUrl, setTakeUrl] = useState<string | null>(null)
  const [takeBlob, setTakeBlob] = useState<Blob | null>(null)
  const [secs, setSecs] = useState(0)
  const [result, setResult] = useState<ReciteScore | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [serverAsr, setServerAsr] = useState(false)
  const [localAsrStatus, setLocalAsrStatus] = useState<LocalAsrStatus>(getLocalAsrStatus())
  const [quranLabStatus, setQuranLabStatus] = useState<QuranLabStatus>(getQuranLabStatus().status)
  const [micLevel, setMicLevel] = useState(0)
  const [statusNote, setStatusNote] = useState('')
  const [attempts, setAttempts] = useState(0)
  const [cursor, setCursor] = useState(-1)
  const [showFullAyah, setShowFullAyah] = useState(false)
  const [signalConfidence, setSignalConfidence] = useState<number | null>(null)
  const [preset, setPreset] = useState<'strict' | 'balanced' | 'sensitive'>('strict')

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
  const workletRef = useRef<AudioWorkletNode | null>(null)
  const workletUrlRef = useRef<string | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const pcmChunksRef = useRef<Float32Array[]>([])
  const pcmRateRef = useRef(16000)
  const lastLocalTextRef = useRef('')
  const quranLabTakeRef = useRef<QuranLabTake | null>(null)
  const quranLabStartRef = useRef<Promise<void> | null>(null)
  const quranLabTextRef = useRef('')
  const quranLabWantedRef = useRef(false)
  const quranLabTokensRef = useRef<number[]>([])
  const quranLabContextRef = useRef('')
  const cursorRef = useRef(-1)
  const lastTokenSigRef = useRef('')
  const runIdRef = useRef(0)
  const scoreAbortRef = useRef<AbortController | null>(null)

  useEffect(() => { wordsRef.current = words }, [words])
  useEffect(() => { return onLocalAsrStatus((s) => setLocalAsrStatus(s)) }, [])
  useEffect(() => { return onQuranLabStatus((s) => setQuranLabStatus(s)) }, [])

  // Recitation words: canonical Tanzil text, Mushaf-true (pause marks attach to
  // their word; the embedded Bismillah presentation prefix is not part of the
  // ayah) — so the word list matches Quran Lab's reference word-for-word.
  const canonical = useMemo(() => {
    if (ayat && ayat.length) return recitationWordsFromAyahs(ayat)
    return recitationWordsFromTokens(words || [], ayahNumber || 0)
  }, [ayat, words, ayahNumber])
  const canonicalWords = useMemo(() => canonical.map((w) => w.word), [canonical])
  const canonicalRef = useRef(canonicalWords)
  useEffect(() => { canonicalRef.current = canonicalWords }, [canonicalWords])

  // Expected reference units concatenated across ayat (for Quran Lab follow-along
  // and calibrated whole-take checking).
  const [refUnits, setRefUnits] = useState<CombinedReference | null>(null)
  const refUnitsRef = useRef<CombinedReference | null>(null)
  useEffect(() => { refUnitsRef.current = refUnits }, [refUnits])
  useEffect(() => {
    let alive = true
    if (!quranLabConfigured() || !surahId || !ayat?.length) { setRefUnits(null); return }
    ;(async () => {
      try {
        const refs: QuranLabReferenceUnits[] = []
        for (const a of ayat) {
          const r = await getQuranLabReferenceUnits(surahId, a.number)
          if (r) refs.push(r)
        }
        if (!alive || !refs.length) return
        setRefUnits(combineReferences(refs))
      } catch { /* reference is optional; follow-along falls back */ }
    })()
    return () => { alive = false }
  }, [surahId, ayat?.map((a) => `${a.number}:${a.uthmani}`).join('|')])

  const hideVerse = phase === 'preparing' || phase === 'recording-verify' || phase === 'checking' || (phase === 'done' && !revealed)
  useEffect(() => { onActiveChange?.(hideVerse); return () => onActiveChange?.(false) }, [hideVerse, onActiveChange])

  useEffect(() => {
    let alive = true
    apiGet<{ available?: boolean }>('/recite/verify')
      .then((d) => { if (alive) setServerAsr(!!d?.available) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!quranLabConfigured()) return
    void ensureQuranLab().catch(() => {})
  }, [])

  const clearTimer = useCallback(() => { if (timerRef.current) window.clearInterval(timerRef.current); timerRef.current = null }, [])
  const clearMidCheck = useCallback(() => { if (midCheckRef.current) { window.clearInterval(midCheckRef.current); midCheckRef.current = null } midCheckingRef.current = false }, [])
  const clearLocalCheck = useCallback(() => { if (localCheckRef.current) { window.clearInterval(localCheckRef.current); localCheckRef.current = null } localCheckingRef.current = false }, [])
  const cleanupStream = useCallback(() => {
    try { processorRef.current?.disconnect() } catch {}
    try { workletRef.current?.disconnect() } catch {}
    if (workletRef.current) { try { workletRef.current.port.onmessage = null } catch {} }
    workletRef.current = null
    if (workletUrlRef.current) { try { URL.revokeObjectURL(workletUrlRef.current) } catch {} workletUrlRef.current = null }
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
      runIdRef.current++
      scoreAbortRef.current?.abort()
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
    setSecs(0); clearTimer()
    timerRef.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
  }

  /** Anti-aliased area-average resampler to the SDK's 16 kHz PCM input. */
  function resampleTo16k(input: Float32Array, rate: number): Float32Array {
    if (rate === 16000) return input.slice()
    if (rate <= 0 || !input.length) return new Float32Array(0)
    const ratio = rate / 16000
    const outLen = Math.floor(input.length / ratio)
    const out = new Float32Array(outLen)
    for (let i = 0; i < outLen; i++) {
      const from = i * ratio
      const to = Math.min(input.length, from + ratio)
      const first = Math.floor(from)
      const last = Math.min(input.length - 1, Math.ceil(to) - 1)
      let sum = 0
      let weight = 0
      for (let k = first; k <= last; k++) {
        const lo = Math.max(from, k)
        const hi = Math.min(to, k + 1)
        const w = Math.max(0, hi - lo)
        if (w > 0) { sum += input[k] * w; weight += w }
      }
      out[i] = weight > 0 ? sum / weight : input[Math.min(input.length - 1, Math.round(from))]
    }
    return out
  }

  function wait(ms: number) { return new Promise<void>((resolve) => window.setTimeout(resolve, ms)) }

  function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error(message)), ms)
      promise.then(
        (value) => { window.clearTimeout(timer); resolve(value) },
        (error) => { window.clearTimeout(timer); reject(error) },
      )
    })
  }

  function advanceCursor(next: number) {
    if (next <= cursorRef.current) return
    const capped = Math.min(next, canonicalRef.current.length - 1)
    cursorRef.current = capped
    setCursor(capped)
  }

  async function startPcmCapture(stream: MediaStream) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new AudioCtx()
      audioCtxRef.current = ctx
      pcmRateRef.current = ctx.sampleRate || 16000
      pcmChunksRef.current = []
      const source = ctx.createMediaStreamSource(stream)
      sourceRef.current = source
      const mute = ctx.createGain(); mute.gain.value = 0
      mute.connect(ctx.destination)

      let lastMeterUpdate = 0
      const onSamples = (copy: Float32Array) => {
        pcmChunksRef.current.push(copy)
        const now = performance.now()
        if (now - lastMeterUpdate > 80) {
          lastMeterUpdate = now
          let sum = 0
          for (let i = 0; i < copy.length; i += 8) sum += copy[i] * copy[i]
          const rms = Math.sqrt(sum / Math.max(1, Math.floor(copy.length / 8)))
          setMicLevel(Math.min(1, rms * 8))
        }
        const take = quranLabTakeRef.current
        if (take) {
          try { take.pushPcm(resampleTo16k(copy, pcmRateRef.current)) } catch {}
        }
      }

      // Prefer AudioWorklet (raw audio thread, batched frames); fall back to
      // ScriptProcessor on browsers where the worklet module cannot load.
      let usingWorklet = false
      if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        try {
          const code = `class QareenPcmProcessor extends AudioWorkletProcessor {
            constructor() { super(); this.buf = new Float32Array(4096); this.n = 0; this.port.onmessage = (e) => { if (e.data && e.data.flush && this.n > 0) { this.port.postMessage(this.buf.slice(0, this.n)); this.n = 0 } } }
            process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) { for (let i = 0; i < c.length; i++) { this.buf[this.n++] = c[i]; if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0 } } } return true }
          }
          registerProcessor('qareen-pcm-capture', QareenPcmProcessor)`
          const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }))
          workletUrlRef.current = url
          await ctx.audioWorklet.addModule(url)
          const node = new AudioWorkletNode(ctx, 'qareen-pcm-capture')
          workletRef.current = node
          node.port.onmessage = (e) => { if (e.data instanceof Float32Array) onSamples(e.data) }
          source.connect(node)
          node.connect(mute)
          usingWorklet = true
        } catch (e) { console.warn('[ReciteCheck] AudioWorklet unavailable, using ScriptProcessor', e) }
      }
      if (!usingWorklet) {
        const processor = ctx.createScriptProcessor(4096, 1, 1)
        processorRef.current = processor
        processor.onaudioprocess = (e) => {
          try { onSamples(new Float32Array(e.inputBuffer.getChannelData(0))) } catch {}
        }
        source.connect(processor)
        processor.connect(mute)
      }
      void ctx.resume().catch(() => {})
    } catch (e) { console.warn('[ReciteCheck] PCM capture unavailable', e) }
  }

  function mergedPcm(maxSeconds = 60): Float32Array | null {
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
      if (to > from) { out.set(c.subarray(from, to), written); written += to - from }
      offset = next
      if (written >= take) break
    }
    if (written < 1600) return null
    return resampleTo16k(written === out.length ? out : out.subarray(0, written), rate)
  }

  function beginRecorder() {
    chunksRef.current = []
    const mr = new MediaRecorder(streamRef.current!)
    mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data) }
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (blob.size > 0) { setTakeBlob(blob); setTakeUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(blob) }) }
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
          if (final.size > 0) { setTakeBlob(final); setTakeUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(final) }) }
          cleanupStream(); resolve()
        }
        try { mr.stop() } catch { resolve() }
      })
    } else cleanupStream()
    return new Blob(chunksRef.current, { type: mr?.mimeType || 'audio/webm' })
  }

  function applyScore(score: ReciteScore, note = '') {
    setResult(score)
    setRevealed(true)
    setAttempts((a) => a + 1)
    onResult?.(score)
    if (score.unjudged || score.words.some((w) => w.verdict === 'unjudged')) {
      const msg = note || 'Heard — not checked. No automatic judgement was made.'
      setStatusNote(msg)
      toast(msg)
      return
    }
    if (note) { setStatusNote(note); toast.error(note); return }
    if (score.passed) toast.success(`Passed (${Math.round(score.score * 100)}%). A qualified teacher confirms tajweed.`)
    else toast.error(`Not passed — ${Math.round(score.score * 100)}%. ${score.wrongCount} flagged, ${score.skippedCount} not reached.`)
  }

  async function tryServerAsr(blob: Blob | null): Promise<ReciteScore | null> {
    if (!serverAsr || !blob || !surahId || !ayahNumber) return null
    try {
      const form = new FormData()
      form.append('audio', blob, 'recitation.webm')
      form.append('surahId', String(surahId))
      form.append('ayahNumber', String(ayahNumber))
      const res = await fetch('/api/recite/verify', { method: 'POST', body: form, credentials: 'same-origin' })
      if (!res.ok) { if ([401, 402, 403, 503].includes(res.status)) setServerAsr(false); return null }
      const json = await res.json()
      if (!json?.ok || !json?.data?.words) return null
      return json.data as ReciteScore
    } catch { return null }
  }

  async function verify() {
    if (phase !== 'idle' && phase !== 'done') return
    const runId = ++runIdRef.current
    scoreAbortRef.current?.abort()
    scoreAbortRef.current = null
    finalizingRef.current = false
    setResult(null); setRevealed(false); setStatusNote('')
    onResult?.(null)
    setCursor(-1); cursorRef.current = -1; setSignalConfidence(null)
    pcmChunksRef.current = []; lastLocalTextRef.current = ''
    lastTokenSigRef.current = ''
    quranLabWantedRef.current = false
    const oldTake = quranLabTakeRef.current; quranLabTakeRef.current = null
    if (oldTake) void oldTake.cancel()
    quranLabTextRef.current = ''; quranLabTokensRef.current = []; quranLabContextRef.current = ''
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPhase('idle')
      toast.error('Recording is not supported here. Use Chrome/Edge over HTTPS with a microphone.')
      return
    }
    setPhase('preparing')
    try {
      let stream: MediaStream
      try {
        // Raw microphone: browser speech processing can suppress/alter the
        // vowel lengths and consonants the calibrated engine measures.
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
        })
      } catch (e) {
        if (runIdRef.current !== runId) return
        const name = (e as { name?: string })?.name
        if (name !== 'OverconstrainedError' && name !== 'NotSupportedError' && name !== 'TypeError') throw e
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      }
      if (runIdRef.current !== runId) { stream.getTracks().forEach((t) => t.stop()); return }
      streamRef.current = stream
      await startPcmCapture(stream)
      if (runIdRef.current !== runId) { cleanupStream(); return }

      // Start the Quran Lab engine in parallel with recording. PCM is buffered
      // from the first moment and replayed into the take once it is ready, so
      // starting and stopping quickly can never bypass the calibrated check.
      if (quranLabConfigured()) {
        quranLabStartRef.current = startQuranLabEngine(runId).catch((e) => {
          console.warn('[ReciteCheck] Quran Lab engine setup failed', e)
        })
      } else if (supported) {
        // Fallback only when Quran Lab is not configured at all.
        const session = startSpeechSession((t) => {
          const a = alignWordSequence(canonicalRef.current, t)
          if (a.cursor >= 0) advanceCursor(a.cursor)
        }, (m, fatal) => { if (fatal) toast.error(m); else { console.warn('[ReciteCheck] speech:', m); setStatusNote(m) } })
        speechRef.current = session
        try { await session.start() } catch (e) { console.warn('[ReciteCheck] speech start failed', e) }
      }
      if (runIdRef.current !== runId) { cleanupStream(); return }
      beginRecorder()
      if (!quranLabConfigured()) {
        startLocalMidChecks()
        if (serverAsr && surahId && ayahNumber) startServerMidChecks()
        setStatusNote('')
      }
    } catch {
      cleanupStream(); setPhase('idle')
      toast.error('Microphone permission is needed to recite. Please allow the mic and try again.')
    }
  }

  async function startQuranLabEngine(runId: number) {
    if (!quranLabConfigured()) return
    quranLabWantedRef.current = true
    quranLabTextRef.current = ''; quranLabTokensRef.current = []
    try {
      setStatusNote('Preparing the Quran recitation checker…')
      // Ensure reference units are ready for live follow-along and whole-take checking.
      if (!refUnitsRef.current && surahId && ayat?.length) {
        try {
          const refs: QuranLabReferenceUnits[] = []
          for (const a of ayat) { const r = await getQuranLabReferenceUnits(surahId, a.number); if (r) refs.push(r) }
          if (refs.length) {
            const ru = combineReferences(refs)
            refUnitsRef.current = ru; setRefUnits(ru)
          }
        } catch {}
      }
      const take = await startQuranLabTake((chunk) => {
        if (runIdRef.current !== runId || !quranLabWantedRef.current) return
        if (chunk.text) quranLabTextRef.current = chunk.text
        // Live highlight uses ONLY the settled head of the hypothesis, never
        // the unstable tail that is still being revised.
        const settledCount = Math.max(0, Math.min(chunk.settledCount, chunk.tokenIds.length))
        const settledIds = chunk.tokenIds.slice(0, settledCount)
        if (settledIds.length) {
          quranLabTokensRef.current = settledIds
          const sig = settledIds.join(',')
          if (sig !== lastTokenSigRef.current) {
            lastTokenSigRef.current = sig
            const ru = refUnitsRef.current
            if (ru?.units?.length) {
              const pos = alignTokenCursor(settledIds, ru.units, ru.wordsPerUnit)
              if (pos.cursorWord >= 0) advanceCursor(pos.cursorWord)
            }
          }
        }
        const confs = (chunk.decoded?.tokens || []).map((t: any) => Number(t?.confidence)).filter((n: number) => Number.isFinite(n) && n > 0)
        if (confs.length) setSignalConfidence(confs.reduce((a, b) => a + b, 0) / confs.length)
      })
      if (!quranLabWantedRef.current || runIdRef.current !== runId) { await take.cancel(); return }
      // Pin the context the take actually runs in (set by startQuranLabTake
      // from the loaded calibration) for the final whole-take analysis.
      quranLabContextRef.current = getQuranLabCalibration()?.context || ''
      quranLabTakeRef.current = take
      const rate = pcmRateRef.current || 16000
      for (const chunk of pcmChunksRef.current) {
        try { take.pushPcm(resampleTo16k(chunk, rate)) } catch {}
      }
      setStatusNote('')
    } catch (e) {
      console.warn('[ReciteCheck] Quran Lab engine unavailable', e)
      if (runIdRef.current === runId) {
        // Never substitute a transcript-based guess for the calibrated check.
        setStatusNote('Quran checker unavailable right now — your take will not be scored automatically. Tap Recite again to retry.')
      }
    }
  }

  function startLocalMidChecks() {
    clearLocalCheck()
    lastLocalTextRef.current = ''
    const runCheck = async () => {
      if (localCheckingRef.current || finalizingRef.current) return
      if (quranLabTakeRef.current && quranLabTokensRef.current.length > 0) return
      const pcm = mergedPcm(30)
      if (!pcm || pcm.length < 16000 * 2) return
      localCheckingRef.current = true
      try {
        setStatusNote('')
        const transcript = (await transcribePCM(pcm, 'ar')).trim()
        if (transcript) {
          lastLocalTextRef.current = transcript
          const a = alignWordSequence(canonicalRef.current, transcript)
          if (a.cursor >= 0) advanceCursor(a.cursor)
          setStatusNote('')
        }
      } catch (e) { console.warn('[ReciteCheck] local ASR check failed', e) }
      finally { localCheckingRef.current = false }
    }
    void ensureLocalAsr().then(() => { void runCheck() }).catch((e) => {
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
        if (!res.ok) { if ([401, 402, 403, 503].includes(res.status)) { setServerAsr(false); clearMidCheck() } return }
        const json = await res.json()
        if (typeof json?.data?.transcript === 'string' && json.data.transcript) {
          const a = alignWordSequence(canonicalRef.current, json.data.transcript)
          if (a.cursor >= 0) advanceCursor(a.cursor)
        }
      } catch { /* next tick */ }
      finally { midCheckingRef.current = false }
    }, 6000)
  }

  async function stopAndScore() {
    if (finalizingRef.current || phase !== 'recording-verify') return
    const runId = runIdRef.current
    finalizingRef.current = true
    clearTimer(); clearMidCheck(); clearLocalCheck()
    setPhase('checking')
    setStatusNote('Finishing audio…')
    const session = speechRef.current
    speechRef.current = null
    let scored: ReciteScore | null = null
    let engineNote = ''

    try {
      // Let the capture thread deliver its last frames, then flush the worklet
      // tail before finishing the take.
      await wait(100)
      try { workletRef.current?.port.postMessage({ flush: true }) } catch {}
      await wait(25)
      const pcm = mergedPcm(60)
      const blob = await stopRecorder()
      if (runIdRef.current !== runId) return

      const quranLabOn = quranLabConfigured()
      let qlFinish: { text: string; heads: Record<string, CtcHead> | null } | null = null
      let loadError = ''

      if (quranLabOn) {
        setStatusNote('Checking your recitation…')
        if (quranLabStartRef.current) {
          try {
            await withTimeout(quranLabStartRef.current, 30000, 'Quran checker did not finish loading')
          } catch (e) {
            loadError = e instanceof Error ? e.message : 'Quran checker did not finish loading'
          }
        }
        if (runIdRef.current !== runId) return
        quranLabWantedRef.current = false
        quranLabStartRef.current = null
        const qlTake = quranLabTakeRef.current
        quranLabTakeRef.current = null
        if (qlTake) {
          try {
            const fin = await withTimeout(qlTake.finish(), 20000, 'Recitation checking timed out')
            qlFinish = { text: fin.text, heads: fin.heads as Record<string, CtcHead> | null }
            // Final settled tokens include the last word's trailing sounds.
            const finalTokens = (fin.decoded?.tokens || [])
              .map((t: any) => Number(t?.id))
              .filter((n: number) => Number.isFinite(n))
            if (finalTokens.length) quranLabTokensRef.current = finalTokens
            const finalConfs = (fin.decoded?.tokens || [])
              .map((t: any) => Number(t?.confidence))
              .filter((n: number) => Number.isFinite(n) && n > 0)
            if (finalConfs.length) setSignalConfidence(finalConfs.reduce((a, b) => a + b, 0) / finalConfs.length)
            // Report recited range (analytics / SDK accounting) regardless of outcome.
            if (surahId && ayat?.length) {
              const from = Math.min(...ayat.map((a) => a.number))
              const to = Math.max(...ayat.map((a) => a.number))
              qlTake.reportRecited(surahId, from, to)
            }
          } catch (e) {
            console.warn('[ReciteCheck] Quran Lab finish failed', e)
            if (!loadError) loadError = e instanceof Error ? e.message : 'Recitation checking timed out'
            try { await qlTake.cancel() } catch {}
          }
        }
        // The calibrated check is the only automatic judgement when Quran Lab
        // is configured; never substitute transcript matching on failure.
        try { await session?.stop() } catch {}
      }

      const useQuranLab = quranLabOn && !!(qlFinish && ((qlFinish.heads && qlFinish.heads['log_probs'] && qlFinish.heads['inter1_log_probs']) || quranLabTokensRef.current.length))
      const hasQuranLabHeads = !!(qlFinish?.heads && qlFinish.heads['log_probs'] && qlFinish.heads['inter1_log_probs'])

      if (!quranLabOn) {
        // Legacy fallback only when this deployment has no Quran Lab key.
        const serverScore = await tryServerAsr(blob)
        if (serverScore) {
          scored = serverScore
        } else {
          let speechTranscript = ''
          try { speechTranscript = (await session?.stop() || '').trim() } catch {}
          let localTranscript = lastLocalTextRef.current.trim()
          if (pcm && pcm.length >= 16000) {
            try {
              localTranscript = (await transcribePCM(pcm, 'ar')).trim() || localTranscript
            } catch (e) {
              console.warn('[ReciteCheck] local ASR final check failed', e)
              if (!localTranscript && blob && blob.size > 4000) {
                try { localTranscript = (await transcribeLocal(blob, 'ar')).trim() } catch {}
              }
            }
          }
          let chosen = ''
          const candidates = [localTranscript, speechTranscript].filter((t) => t && normalizeForRecitation(t).length > 0)
          if (candidates.length === 1) chosen = candidates[0]
          else if (candidates.length > 1) {
            chosen = candidates.sort((a, b) => {
              const sa = scoreRecitation(canonicalRef.current, a, 'speech')
              const sb = scoreRecitation(canonicalRef.current, b, 'speech')
              return (sb.score - sa.score) || (sa.mistakes - sb.mistakes)
            })[0]
          }
          if (chosen) {
            const a = alignWordSequence(canonicalRef.current, chosen)
            if (a.cursor >= 0) advanceCursor(a.cursor)
          }
          const fallback = scoreRecitation(canonicalRef.current, chosen, 'speech')
          scored = { ...fallback, passed: fallback.score >= 0.8 && fallback.wrongCount === 0 }
        }
      } else {
        // Position tracking only (never a correctness judgement): where the
        // recitation reached in the canonical ayah. The final decoded token
        // stream is the source of truth for the per-word reached mask.
        const cal = getQuranLabCalibration(quranLabContextRef.current || undefined)
        const ru = refUnitsRef.current || refUnits
        let tokenPos: ReturnType<typeof alignTokenCursor> | null = null
        if (useQuranLab && hasQuranLabHeads && quranLabTokensRef.current.length && ru?.units?.length) {
          tokenPos = alignTokenCursor(quranLabTokensRef.current, ru.units, ru.wordsPerUnit)
          if (tokenPos.cursorWord >= 0) {
            cursorRef.current = Math.min(tokenPos.cursorWord, canonicalRef.current.length - 1)
            setCursor(cursorRef.current)
          }
        } else if (useQuranLab && quranLabTokensRef.current.length && ru?.units?.length) {
          // Still show position for an unjudged take.
          tokenPos = alignTokenCursor(quranLabTokensRef.current, ru.units, ru.wordsPerUnit)
        }

        const context = quranLabContextRef.current || cal?.context || ''
        const wordCount = ru?.wordCount ?? 0
        const engineRunnable = useQuranLab && hasQuranLabHeads && !!tokenPos && !!cal && !!ru?.units?.length && wordCount === canonicalRef.current.length && wordCount > 0
        if (engineRunnable) {
          const controller = new AbortController()
          scoreAbortRef.current = controller
          const timeout = window.setTimeout(() => controller.abort(), 25000)
          try {
            const analysis = await analyzeTakeOffMainThread({
              heads: qlFinish!.heads!,
              calibration: cal!.calibration,
              context,
              units: ru!.units,
              wordCount,
              preset,
              wordPreset: 'strict',
              // Only validated checks may influence an automatic verdict.
              // Unvalidated/experimental site checks are never opted in here.
              optIn: [],
            }, controller.signal)
            if (runIdRef.current !== runId) return
            const flaggedWords = new Set<number>()
            const hasWordReadout = analysis.words.length >= wordCount
            if (hasWordReadout) {
              // The calibrated per-word readout is the word verdict. Site
              // checks are supplementary evidence and must not turn a word red.
              for (const w of analysis.words) if (w.flagged) flaggedWords.add(w.word)
            } else {
              // Calibration without a word block: use its validated site flags.
              for (const f of analysis.flags) if (f.status === 'validated') flaggedWords.add(f.word)
            }
            const reachedWords = Array.from(
              { length: canonicalRef.current.length },
              (_, idx) => tokenPos?.wordReached[idx] === true,
            )
            const engine = scoreEngineTake({ wordCount: canonicalRef.current.length, flaggedWords, reached: reachedWords })
            const wordsResult = canonicalRef.current.map((word, idx) => ({ word, verdict: engine.verdicts[idx] }))
            scored = {
              words: wordsResult,
              score: engine.score,
              mistakes: engine.wrong + engine.skipped,
              wrongCount: engine.wrong,
              skippedCount: engine.skipped,
              extraHeardCount: 0,
              passed: engine.passed,
              transcript: '[Quran Lab calibrated check]',
              mode: 'speech',
              unvalidated: analysis.unvalidated,
            }
          } catch (e) {
            console.warn('[ReciteCheck] calibrated engine scoring failed', e)
            engineNote = controller.signal.aborted
              ? 'Checking took too long on this device — your recitation was heard but not checked. Tap Recite again to retry.'
              : 'The automatic check could not complete — your recitation was heard but not checked. Tap Recite again to retry.'
            scored = null
          } finally {
            window.clearTimeout(timeout)
            if (scoreAbortRef.current === controller) scoreAbortRef.current = null
          }
        }

        if (!scored) {
          if (!engineNote) {
            if (loadError) engineNote = `${loadError} — your recitation was heard but not checked. Tap Recite again to retry.`
            else if (!cal) engineNote = 'The calibrated Quran Lab check is unavailable here — your recitation was heard but not checked. Tap Recite again to retry.'
            else if (!hasQuranLabHeads || !tokenPos || !ru?.units?.length) engineNote = 'Calibrated Quran Lab check unavailable — your recitation was heard but not checked. Tap Recite again to retry.'
            else if (wordCount !== canonicalRef.current.length) engineNote = 'Quran Lab reference does not match this ayah’s word count — your recitation was heard but not checked.'
            else engineNote = 'Your recitation was heard but not checked. Tap Recite again to retry.'
          }
          scored = {
            words: canonicalRef.current.map((word) => ({ word, verdict: 'unjudged' as const })),
            score: 0,
            mistakes: 0,
            wrongCount: 0,
            skippedCount: 0,
            extraHeardCount: 0,
            passed: false,
            transcript: '[Quran Lab — heard, not judged]',
            mode: 'speech',
            unjudged: true,
          }
        }
      }
    } catch (e) {
      console.warn('[ReciteCheck] recitation check failed', e)
      if (!scored) {
        engineNote = 'The automatic check could not complete — your recitation was heard but not checked. Tap Recite again to retry.'
        scored = {
          words: canonicalRef.current.map((word) => ({ word, verdict: 'unjudged' as const })),
          score: 0, mistakes: 0, wrongCount: 0, skippedCount: 0, extraHeardCount: 0,
          passed: false, transcript: '[not checked]', mode: 'speech', unjudged: true,
        }
      }
    } finally {
      finalizingRef.current = false
    }

    if (runIdRef.current !== runId) return
    if (!scored) return
    setPhase('done')
    if (!engineNote) setStatusNote('')
    applyScore(scored, engineNote)
  }

  function reset() {
    runIdRef.current++
    scoreAbortRef.current?.abort(); scoreAbortRef.current = null
    finalizingRef.current = false
    clearTimer(); clearMidCheck(); clearLocalCheck()
    quranLabWantedRef.current = false
    quranLabStartRef.current = null
    const take = quranLabTakeRef.current; quranLabTakeRef.current = null
    if (take) void take.cancel()
    quranLabTextRef.current = ''; quranLabTokensRef.current = []
    lastTokenSigRef.current = ''
    cleanupStream()
    setResult(null); setTakeUrl(null); setTakeBlob(null)
    setRevealed(false)
    onResult?.(null)
    setStatusNote(''); setMicLevel(0); setCursor(-1); cursorRef.current = -1; setSignalConfidence(null)
    pcmChunksRef.current = []; lastLocalTextRef.current = ''
    setPhase('idle')
  }

  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const active = phase === 'recording-verify'
  const busy = phase === 'preparing' || phase === 'checking'
  const quranLabOn = quranLabConfigured()
  const fallbackActive = !quranLabOn
  const checkerState = active
    ? { dot: 'bg-destructive animate-pulse', title: 'Listening' }
    : phase === 'checking'
      ? { dot: 'bg-amber-500 animate-pulse', title: 'Checking your recitation' }
      : phase === 'preparing'
        ? { dot: 'bg-amber-500 animate-pulse', title: 'Preparing microphone' }
        : quranLabOn && quranLabStatus === 'ready'
          ? { dot: 'bg-emerald-500', title: 'Quran checker ready' }
          : quranLabOn && (quranLabStatus === 'loading' || quranLabStatus === 'idle')
            ? { dot: 'bg-amber-500 animate-pulse', title: 'Loading Quran checker' }
            : quranLabOn
              ? { dot: 'bg-amber-500', title: 'Quran checker unavailable' }
              : { dot: 'bg-amber-500', title: 'Local checker' }
  const unjudged = !!result && (result.unjudged === true || result.words.some((w) => w.verdict === 'unjudged'))
  const resultTitle = result
    ? unjudged
      ? 'Heard — not checked'
      : result.passed
        ? `Passed · ${Math.round(result.score * 100)}%`
        : `Not passed · ${result.wrongCount} flagged, ${result.skippedCount} not reached`
    : ''

  return (
    <div className="rounded-xl border bg-muted/30 p-3 space-y-2.5" data-testid="recite-check">
      {/* Canonical word follow-along — visual status only, no distracting text */}
      <div className="rounded-xl border bg-background/60 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2" dir="ltr">
          <div className="flex items-center gap-2">
            <span className={cn('h-2 w-2 rounded-full', checkerState.dot)} title={checkerState.title} aria-label={checkerState.title} />
            {result && (
              <span className={cn('text-[10px] font-medium', unjudged ? 'text-muted-foreground' : result.passed ? 'text-emerald-600' : 'text-destructive')} aria-label={resultTitle} title={resultTitle}>
                {unjudged ? '—' : `${Math.round(result.score * 100)}%`}
              </span>
            )}
            {active && <span className="text-[10px] tabular-nums text-muted-foreground">{timer}</span>}
          </div>
          <button
            type="button"
            onClick={() => setShowFullAyah((v) => !v)}
            aria-pressed={showFullAyah}
            aria-label="Show full ayah to follow along"
            title="Show full ayah to follow along"
            className={cn('rounded-md px-1.5 py-0.5 text-sm leading-none', showFullAyah ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:bg-muted')}
          >
            {showFullAyah ? '◉' : '◎'}
          </button>
        </div>

        <div dir="rtl" lang="ar" className="min-h-[3.25rem] rounded-md bg-muted/20 p-3">
          <div className="flex flex-wrap gap-x-2 gap-y-2 leading-loose justify-start" aria-label="Ayah words">
            {canonicalWords.map((w, i) => {
              const isCurrent = i === cursor
              const isPast = i <= cursor
              const visible = showFullAyah || isPast || revealed
              const verdict = revealed ? result?.words[i]?.verdict : undefined
              return (
                <span
                  key={`${i}-${w}`}
                  className={cn(
                    'quran-text font-scheherazade text-xl sm:text-2xl rounded-md px-1.5 py-0.5 transition-all duration-150 [unicode-bidi:isolate]',
                    visible ? 'opacity-100' : 'opacity-0 select-none',
                    !revealed && isCurrent && 'bg-primary/15 text-primary ring-1 ring-primary/30',
                    !revealed && isPast && !isCurrent && 'text-foreground/90',
                    !revealed && !isPast && showFullAyah && 'text-muted-foreground/50',
                    verdict === 'correct' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                    verdict === 'wrong' && 'bg-destructive/20 text-destructive underline decoration-wavy',
                    verdict === 'skipped' && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                    verdict === 'unjudged' && 'bg-muted/40',
                  )}
                >
                  {visible ? w : 'ـ'}
                </span>
              )
            })}
          </div>
        </div>

        {/* Per-word status dots (green checked, red flagged, amber not reached) */}
        <div className="flex items-center justify-center gap-1 flex-wrap" dir="ltr" aria-label="Word status">
          {canonicalWords.map((_, i) => {
            const verdict = revealed ? result?.words[i]?.verdict : undefined
            const color = verdict === 'wrong'
              ? 'bg-destructive'
              : verdict === 'skipped'
                ? 'bg-amber-500'
                : verdict === 'unjudged'
                  ? 'bg-muted-foreground/40'
                  : verdict === 'correct' || (!revealed && i <= cursor)
                    ? 'bg-emerald-500'
                    : 'bg-muted-foreground/25'
            return <span key={i} className={cn('h-1.5 w-1.5 rounded-full', color, !revealed && i === cursor && 'ring-1 ring-primary')} />
          })}
        </div>

        {active && (
          <div className="h-1.5 rounded-full bg-muted overflow-hidden" dir="ltr" aria-label="Microphone level">
            <div className="h-full rounded-full bg-primary transition-all duration-150" style={{ width: `${Math.max(4, Math.round(micLevel * 100))}%` }} />
          </div>
        )}
      </div>

      {/* Main controls — icons + essential actions only */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={onPlayReference} aria-label="Play reciter" title="Play reciter">▶</Button>
        {(phase === 'idle' || phase === 'done') && (
          <Button size="sm" onClick={verify}>{attempts > 0 ? '🎙 Recite again' : '🎙 Recite & check'}</Button>
        )}
        {phase === 'recording-verify' && (
          <Button size="sm" variant="destructive" onClick={() => void stopAndScore()}>■ Stop</Button>
        )}
        {(phase === 'preparing' || phase === 'checking') && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status" aria-live="polite" data-testid="recite-checking">
            <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full border-2 border-muted-foreground/40 border-t-primary animate-spin" />
            {phase === 'preparing' ? 'Preparing…' : 'Checking…'}
          </span>
        )}
        {phase === 'done' && <Button size="sm" variant="ghost" onClick={reset} aria-label="Reset" title="Reset">↺</Button>}
        <span className="text-[10px] text-muted-foreground ml-auto">{label}</span>
      </div>

      {statusNote && phase !== 'idle' && !active && (
        <p className="rounded-md border bg-background/60 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-400" role="status" aria-live="polite">
          {statusNote}
        </p>
      )}

      {takeUrl && <audio controls src={takeUrl} className="h-9 w-full" />}

      {/* Compact footer — status notes, settings, legend, notes and credit */}
      <details className="rounded-lg border bg-background/40 px-3 py-1.5 text-[11px] text-muted-foreground" dir="ltr">
        <summary className="cursor-pointer select-none list-none flex items-center gap-1.5 py-0.5">
          <span aria-hidden="true">ⓘ</span>
          <span className="sr-only">Details</span>
          {result && (
            <span className="flex items-center gap-1">
              {unjudged && <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" title="heard, not checked" />}
              {!unjudged && result.wrongCount > 0 && <span className="h-1.5 w-1.5 rounded-full bg-destructive" title={`${result.wrongCount} flagged`} />}
              {!unjudged && result.skippedCount > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title={`${result.skippedCount} not reached`} />}
            </span>
          )}
        </summary>
        <div className="mt-2 space-y-1.5 pb-1">
          <p>Recite from memory; the ayah appears as you go. Stop to check.</p>
          {statusNote && !active && <p className="text-amber-700/90 dark:text-amber-400">{statusNote}</p>}
          {active && quranLabOn && (quranLabStatus === 'loading' || quranLabStatus === 'idle') && <p>Loading Quran checker…</p>}
          {quranLabOn && quranLabStatus === 'ready' && <p>Quran checker ready.</p>}
          {active && fallbackActive && localAsrStatus === 'loading' && <p>Loading local checker…</p>}
          {active && fallbackActive && localAsrStatus === 'ready' && <p>Local checker ready.</p>}
          {!quranLabOn && <p className="text-amber-700/90">Quran Lab key is not active here; using local fallback. Set NEXT_PUBLIC_QURANLAB_KEY in Vercel for Quran-specific checking.</p>}
          {quranLabOn && (quranLabStatus === 'error' || quranLabStatus === 'unavailable') && <p className="text-amber-700/90 dark:text-amber-400">Quran Lab is unavailable right now; takes are heard but not judged until it reconnects. Tap Recite again to retry.</p>}
          {active && signalConfidence != null && <p>Quran Lab signal: {Math.round(signalConfidence * 100)}%</p>}
          {active && <p>Mic: {micLevel > 0.02 ? 'heard' : 'listening'}</p>}
          {result && (
            <p>
              {unjudged ? (
                <><span className="text-muted-foreground">● heard (not checked)</span> · not checked</>
              ) : (
                <>
                  <span className="text-emerald-600">● checked · no flag</span> · <span className="text-destructive">● flagged{result.unvalidated ? ' (not validated yet)' : ''}</span> · <span className="text-amber-600">● not reached</span> · {Math.round(result.score * 100)}% checked
                </>
              )}
            </p>
          )}
          {quranLabOn && (
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span>Sensitivity:</span>
              {(['strict', 'balanced', 'sensitive'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPreset(p)}
                  className={cn('rounded border px-1.5 py-0.5 text-[10px] capitalize', preset === p ? 'border-primary text-primary bg-primary/10' : 'border-muted')}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
          {required && !result?.passed && <p>Recite the ayah with at least 80% of its words unflagged and its last word reached and unflagged to continue — retry as many times as you like. A different passage, unclear words or missed words are all flagged.</p>}
          <p>Quran text: <a className="underline" href="https://tanzil.net" target="_blank" rel="noreferrer">Tanzil.net</a> (used verbatim). Automatic checking assists memorisation; some checks are not validated yet. A qualified teacher confirms tajweed.</p>
        </div>
      </details>
    </div>
  )
}
