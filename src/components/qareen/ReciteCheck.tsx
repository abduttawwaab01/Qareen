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
//  3. On Stop, the real ayah is revealed and every word is compared
//     (green = correct, red = flagged/wrong, amber = not reached/skipped).
//     Full tally is required to pass.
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
import { alignWordSequence, alignTokenCursor, canonicalWordsFromAyahs } from '@/lib/recite-align'
import { analyzeTake, type CtcHead } from '@/lib/quranlab-engine'
import { apiGet } from './api'
import { ensureLocalAsr, transcribeLocal, transcribePCM, getLocalAsrStatus, onLocalAsrStatus, type LocalAsrStatus } from '@/lib/local-asr'
import { ensureQuranLab, startQuranLabTake, quranLabConfigured, getQuranLabStatus, onQuranLabStatus, getQuranLabReferenceUnits, getQuranLabCalibration, type QuranLabStatus, type QuranLabTake, type QuranLabReferenceUnits } from '@/lib/quranlab-asr'

type Phase = 'idle' | 'recording-verify' | 'scoring' | 'done'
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
  onResult?: (score: ReciteScore) => void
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
  const [preset, setPreset] = useState<'strict' | 'balanced' | 'sensitive'>('balanced')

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
  const quranLabTokensRef = useRef<number[]>([])
  const quranLabContextRef = useRef('')
  const cursorRef = useRef(-1)

  useEffect(() => { wordsRef.current = words }, [words])
  useEffect(() => { return onLocalAsrStatus((s) => setLocalAsrStatus(s)) }, [])
  useEffect(() => { return onQuranLabStatus((s) => setQuranLabStatus(s)) }, [])

  const canonical = useMemo(() => {
    if (ayat && ayat.length) return canonicalWordsFromAyahs(ayat)
    return (words || []).map((word, i) => ({ word, ayahNumber: ayahNumber || 0, wordIndex: i }))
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

  const hideVerse = phase === 'recording-verify' || phase === 'scoring' || (phase === 'done' && !revealed)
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
    setSecs(0); clearTimer()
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

  function advanceCursor(next: number) {
    if (next <= cursorRef.current) return
    const capped = Math.min(next, canonicalRef.current.length - 1)
    cursorRef.current = capped
    setCursor(capped)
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
        const copy = new Float32Array(input)
        pcmChunksRef.current.push(copy)
        let sum = 0
        for (let i = 0; i < input.length; i += 8) { const v = input[i]; sum += v * v }
        const rms = Math.sqrt(sum / Math.max(1, Math.floor(input.length / 8)))
        setMicLevel(Math.min(1, rms * 8))
        const take = quranLabTakeRef.current
        if (take) {
          try { take.pushPcm(downsampleTo16k(copy, pcmRateRef.current)) } catch {}
        }
      }
      source.connect(processor)
      const mute = ctx.createGain(); mute.gain.value = 0
      processor.connect(mute); mute.connect(ctx.destination)
      void ctx.resume().catch(() => {})
    } catch (e) { console.warn('[ReciteCheck] PCM capture unavailable', e) }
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
      if (to > from) { out.set(c.subarray(from, to), written); written += to - from }
      offset = next
      if (written >= take) break
    }
    if (written < 1600) return null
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
    setPhase('done')
    return new Blob(chunksRef.current, { type: mr?.mimeType || 'audio/webm' })
  }

  function applyScore(score: ReciteScore, note = '') {
    setResult(score)
    setRevealed(true)
    setAttempts((a) => a + 1)
    onResult?.(score)
    if (note) { setStatusNote(note); toast.error(note); return }
    if (score.passed) toast.success(`Passed (${Math.round(score.score * 100)}%). A qualified teacher confirms tajweed.`)
    else toast.error(`Not passed — ${Math.round(score.score * 100)}%. ${score.wrongCount} flagged, ${score.skippedCount} not reached.`)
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
      if (!res.ok) { if ([401, 402, 403, 503].includes(res.status)) setServerAsr(false); return false }
      const json = await res.json()
      if (!json?.ok || !json?.data?.words) return false
      applyScore(json.data as ReciteScore)
      return true
    } catch { return false }
  }

  async function verify() {
    if (phase !== 'idle' && phase !== 'done') return
    setResult(null); setRevealed(false); setStatusNote('')
    setCursor(-1); cursorRef.current = -1; setSignalConfidence(null)
    pcmChunksRef.current = []; lastLocalTextRef.current = ''
    quranLabWantedRef.current = false
    const oldTake = quranLabTakeRef.current; quranLabTakeRef.current = null
    if (oldTake) void oldTake.cancel()
    quranLabTextRef.current = ''; quranLabTokensRef.current = []; quranLabContextRef.current = ''
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPhase('idle')
      toast.error('Recording is not supported here. Use Chrome/Edge over HTTPS with a microphone.')
      return
    }
    setPhase('recording-verify')
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      startPcmCapture(streamRef.current)
      if (quranLabConfigured()) {
        void startQuranLabEngine()
      } else if (supported) {
        // Fallback only when Quran Lab is not configured (avoid browser-speech jargon).
        const session = startSpeechSession((t) => {
          const a = alignWordSequence(canonicalRef.current, t)
          if (a.cursor >= 0) advanceCursor(a.cursor)
        }, (m, fatal) => { if (fatal) toast.error(m); else { console.warn('[ReciteCheck] speech:', m); setStatusNote(m) } })
        speechRef.current = session
        try { await session.start() } catch (e) { console.warn('[ReciteCheck] speech start failed', e) }
      }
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

  async function startQuranLabEngine() {
    if (!quranLabConfigured()) return
    quranLabWantedRef.current = true
    quranLabTextRef.current = ''; quranLabTokensRef.current = []
    try {
      setStatusNote('Loading Quran recitation checker…')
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
      // Capture the calibration's context for the final analysis (the default
      // session context matches the calibration's default_context).
      const context = getQuranLabCalibration()?.context || ''
      quranLabContextRef.current = context
      const take = await startQuranLabTake((chunk) => {
        if (chunk.text) quranLabTextRef.current = chunk.text
        // Position follow-along from decoded token ids (no judgement).
        const ids = chunk.tokenIds
        if (ids.length) {
          quranLabTokensRef.current = ids
          const ru = refUnitsRef.current
          if (ru?.units?.length) {
            const pos = alignTokenCursor(ids, ru.units, ru.wordsPerUnit)
            if (pos.cursorWord >= 0) advanceCursor(pos.cursorWord)
          }
        }
        const confs = (chunk.decoded?.tokens || []).map((t: any) => Number(t?.confidence)).filter((n: number) => Number.isFinite(n) && n > 0)
        if (confs.length) setSignalConfidence(confs.reduce((a, b) => a + b, 0) / confs.length)
      })
      if (!quranLabWantedRef.current) { await take.cancel(); return }
      quranLabTakeRef.current = take
      const rate = pcmRateRef.current || 16000
      for (const chunk of pcmChunksRef.current) { try { take.pushPcm(downsampleTo16k(chunk, rate)) } catch {} }
      setStatusNote('')
    } catch (e) {
      console.warn('[ReciteCheck] Quran Lab engine unavailable', e)
      if (quranLabWantedRef.current) {
        // Keep live follow-along and final checking working via the local fallback.
        startLocalMidChecks()
        if (supported && !speechRef.current) {
          const session = startSpeechSession((t) => {
            const a = alignWordSequence(canonicalRef.current, t)
            if (a.cursor >= 0) advanceCursor(a.cursor)
          })
          speechRef.current = session
          try { await session.start() } catch {}
        }
        setStatusNote('Quran Lab checker unavailable — using local fallback.')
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
    if (finalizingRef.current) return
    finalizingRef.current = true
    setStatusNote('Checking your recitation…')
    const session = speechRef.current
    speechRef.current = null
    const pcm = mergedPcm(60)
    const blob = await stopRecorder()

    // 1) Quran Lab (Quran-specific) — full take + calibrated engine.
    let hasQuranLabTokens = quranLabTokensRef.current.length > 0
    let qlFinish: { text: string; heads: Record<string, CtcHead> | null } | null = null
    const qlTake = quranLabTakeRef.current
    quranLabTakeRef.current = null
    quranLabWantedRef.current = false
    if (qlTake) {
      try {
        const fin = await qlTake.finish()
        qlFinish = { text: fin.text, heads: fin.heads as Record<string, CtcHead> | null }
        // Final settled tokens often include the last word's trailing sounds,
        // which arrive only when the take finishes (not in live chunks).
        const finalTokens = (fin.decoded?.tokens || [])
          .map((t: any) => Number(t?.id))
          .filter((n: number) => Number.isFinite(n))
        if (finalTokens.length) {
          quranLabTokensRef.current = finalTokens
          hasQuranLabTokens = true
        }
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
      } catch (e) { console.warn('[ReciteCheck] Quran Lab finish failed', e) }
    }

    const hasQuranLabHeads = !!(qlFinish?.heads && qlFinish.heads['log_probs'] && qlFinish.heads['inter1_log_probs'])
    // Only real Quran Lab audio evidence activates the Quran Lab path; decoded
    // text alone is never used to judge a recitation.
    const useQuranLab = hasQuranLabHeads || hasQuranLabTokens

    // 2) Fallback engines only when Quran Lab did not produce usable evidence.
    let speechTranscript = ''
    let localTranscript = lastLocalTextRef.current.trim()
    if (!useQuranLab) {
      // Server ASR (optional) fallback.
      if (!quranLabConfigured() && await tryServerAsr(blob)) { finalizingRef.current = false; setStatusNote(''); return }
      // Stop browser speech (do not display transcript).
      try { speechTranscript = (await session?.stop() || '').trim() } catch {}
      // Local Qur'an Whisper fallback (better than browser speech for Quran).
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
    } else {
      // Quran Lab produced evidence — stop browser speech silently (no jargon display).
      try { await session?.stop() } catch {}
    }

    // Best fallback transcript only when Quran Lab is not active.
    let chosen = ''
    if (!useQuranLab) {
      const candidates = [localTranscript, speechTranscript].filter((t) => t && normalizeForRecitation(t).length > 0)
      if (candidates.length === 1) chosen = candidates[0]
      else if (candidates.length > 1) {
        chosen = candidates.sort((a, b) => {
          const sa = scoreRecitation(canonicalRef.current, a, 'speech')
          const sb = scoreRecitation(canonicalRef.current, b, 'speech')
          return (sb.score - sa.score) || (sa.mistakes - sb.mistakes)
        })[0]
      }
    }

    const cal = getQuranLabCalibration()
    const ru = refUnitsRef.current || refUnits
    // Position tracking only (never a correctness judgement): where the
    // recitation reached in the canonical ayah.
    let tokenCoverage = 0
    let tokenPos: { cursorWord: number; matchedUnits: number; confidence: number; coverage: number; reachedEnd?: boolean; wordMatched?: number[]; wordTotal?: number[] } | null = null
    if (useQuranLab && hasQuranLabTokens && ru?.units?.length) {
      tokenPos = alignTokenCursor(quranLabTokensRef.current, ru.units, ru.wordsPerUnit)
      tokenCoverage = tokenPos.coverage
      // Use the final-take alignment as the source of truth. Live chunks can
      // advance optimistically; the final decoded token stream decides reach.
      if (tokenPos.cursorWord >= 0) {
        cursorRef.current = Math.min(tokenPos.cursorWord, canonicalRef.current.length - 1)
        setCursor(cursorRef.current)
      } else {
        cursorRef.current = -1
        setCursor(-1)
      }
    } else if (!useQuranLab) {
      const a = alignWordSequence(canonicalRef.current, chosen)
      if (a.cursor >= 0) advanceCursor(a.cursor)
    }
    const reached = useQuranLab ? cursorRef.current : Math.max(cursorRef.current, alignWordSequence(canonicalRef.current, chosen).cursor)

    // Preferred scoring: Quran Lab calibrated engine over the whole take's CTC
    // heads (documented, vector-checked). A word is red only when the engine
    // flags it; green means reached with no calibrated flag; amber means not
    // reached. Decoded text/token diffs never decide a mistake or a pass.
    let scored: ReciteScore | null = null
    let engineNote = ''
    const PASS_MARK = 0.8
    if (useQuranLab) {
      const context = quranLabContextRef.current || cal?.context || ''
      // If the recited tokens do not match this ayah's reference path at all,
      // treat the take as not matching the selected ayah (position-tracking
      // evidence) rather than showing the canonical ayah as correct.
      const wrongAyah = hasQuranLabTokens && ru?.units?.length
        ? (tokenPos ? (tokenPos.cursorWord < 0 && tokenPos.matchedUnits < 2) || (tokenPos.coverage < 0.2 && tokenPos.matchedUnits < Math.max(3, Math.floor((ru.units?.length || 0) * 0.12))) : false)
        : false
      if (wrongAyah) {
        const wordsResult = canonicalRef.current.map((word) => ({ word, verdict: 'wrong' as const }))
        scored = {
          words: wordsResult,
          score: 0,
          mistakes: wordsResult.length,
          wrongCount: wordsResult.length,
          skippedCount: 0,
          extraHeardCount: 0,
          passed: false,
          transcript: '[Quran Lab calibrated check]',
          mode: 'speech',
        }
        engineNote = 'This does not match the selected ayah. Recite the ayah shown above.'
      } else if (hasQuranLabHeads && cal && ru?.units?.length) {
        if (ru.wordCount !== canonicalRef.current.length) {
          // Word segmentation differs from the displayed Tanzil words; mapping
          // engine flags to the wrong words would give misleading feedback.
          engineNote = 'Quran Lab reference does not match this ayah’s word count — automatic check unavailable.'
        } else {
          try {
            const analysis = analyzeTake({
              heads: qlFinish!.heads!,
              calibration: cal.calibration,
              context,
              units: ru.units,
              wordCount: ru.wordCount,
              preset,
              // The loaded calibration marks its site classes "unverified".
              // Opt in by status (as the docs' vectors opt in by class) so the
              // engine's flags actually gate the check; the screen labels them
              // as not validated yet.
              optIn: ['unverified', 'experimental'],
            })
            const flaggedWords = new Set<number>()
            for (const f of analysis.flags) flaggedWords.add(f.word)
            for (const w of analysis.words) if (w.flagged) flaggedWords.add(w.word)
            // If the final token stream reached the end of the ayah, don't
            // leave the last word amber because of a missing trailing word bar.
            const reachedEnd = !!tokenPos?.reachedEnd || (reached >= canonicalRef.current.length - 2 && (tokenPos?.coverage ?? 0) >= 0.92)
            const effectiveReached = reachedEnd ? canonicalRef.current.length - 1 : reached
            const wordsResult = canonicalRef.current.map((word, idx) => {
              const total = tokenPos?.wordTotal?.[idx] ?? 0
              const matched = tokenPos?.wordMatched?.[idx] ?? 0
              const wordCovered = total > 0 ? matched / total >= 0.45 : idx <= reached
              const isLastWord = idx === canonicalRef.current.length - 1
              const lastWordCovered = isLastWord && total > 0 && matched / total >= 0.45
              const verdict = (flaggedWords.has(idx)
                ? 'wrong'
                : (wordCovered || lastWordCovered || (!isLastWord && idx <= reached) || (isLastWord && reachedEnd)) ? 'correct' : 'skipped') as 'wrong' | 'correct' | 'skipped'
              return { word, verdict }
            })
            const correct = wordsResult.filter((w) => w.verdict === 'correct').length
            const wrongCount = wordsResult.filter((w) => w.verdict === 'wrong').length
            const skippedCount = wordsResult.filter((w) => w.verdict === 'skipped').length
            const score = wordsResult.length ? correct / wordsResult.length : 0
            scored = {
              words: wordsResult,
              score,
              mistakes: wrongCount + skippedCount,
              wrongCount,
              skippedCount,
              extraHeardCount: 0,
              passed: hasQuranLabTokens && score >= PASS_MARK && wrongCount === 0,
              transcript: '[Quran Lab calibrated check]',
              mode: 'speech',
            }
            if (reachedEnd) advanceCursor(canonicalRef.current.length - 1)
          } catch (e) {
            console.warn('[ReciteCheck] calibrated engine scoring failed', e)
            engineNote = 'Calibrated Quran Lab check unavailable — showing what was heard; no automatic judgement.'
          }
        }
      } else {
        engineNote = 'Calibrated Quran Lab check unavailable — showing what was heard; no automatic judgement.'
      }
      // When the engine cannot run, show what was heard (reached words) and
      // judge nothing — never fall back to a text/token diff.
      if (!scored) {
        const wordsResult = canonicalRef.current.map((word, idx) => ({
          word,
          verdict: (idx <= reached ? 'correct' : 'skipped') as 'correct' | 'skipped',
        }))
        const correct = wordsResult.filter((w) => w.verdict === 'correct').length
        const skippedCount = wordsResult.filter((w) => w.verdict === 'skipped').length
        scored = {
          words: wordsResult,
          score: wordsResult.length ? correct / wordsResult.length : 0,
          mistakes: skippedCount,
          wrongCount: 0,
          skippedCount,
          extraHeardCount: 0,
          passed: false,
          transcript: '[Quran Lab — not validated]',
          mode: 'speech',
        }
      }
    } else {
      // Fallback scoring: Qareen word alignment over the best available transcript.
      const fallback = scoreRecitation(canonicalRef.current, chosen, 'speech')
      scored = { ...fallback, passed: fallback.score >= PASS_MARK && fallback.wrongCount === 0 }
    }

    // Keep cursor at end when fully passed (nice visual).
    if (scored.passed) advanceCursor(canonicalRef.current.length - 1)

    setStatusNote('')
    finalizingRef.current = false
    applyScore(scored, engineNote)
  }

  function reset() {
    quranLabWantedRef.current = false
    const take = quranLabTakeRef.current; quranLabTakeRef.current = null
    if (take) void take.cancel()
    quranLabTextRef.current = ''; quranLabTokensRef.current = []
    setResult(null); setTakeUrl(null); setTakeBlob(null)
    setRevealed(false)
    setStatusNote(''); setMicLevel(0); setCursor(-1); cursorRef.current = -1; setSignalConfidence(null)
    pcmChunksRef.current = []; lastLocalTextRef.current = ''
    setPhase('idle')
  }

  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const active = phase === 'recording-verify'
  const quranLabOn = quranLabConfigured()
  const fallbackActive = !quranLabOn || quranLabStatus === 'error' || quranLabStatus === 'unavailable'
  const checkerState = active
    ? { dot: 'bg-destructive animate-pulse', title: 'Listening' }
    : quranLabOn && quranLabStatus === 'ready'
      ? { dot: 'bg-emerald-500', title: 'Quran checker ready' }
      : quranLabOn && (quranLabStatus === 'loading' || quranLabStatus === 'idle')
        ? { dot: 'bg-amber-500 animate-pulse', title: 'Loading Quran checker' }
        : quranLabOn
          ? { dot: 'bg-destructive', title: 'Quran checker unavailable — using local fallback' }
          : { dot: 'bg-amber-500', title: 'Local checker' }
  const resultTitle = result
    ? result.passed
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
              <span className={cn('text-[10px] font-medium', result.passed ? 'text-emerald-600' : 'text-destructive')} aria-label={resultTitle} title={resultTitle}>
                {Math.round(result.score * 100)}%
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
          <Button size="sm" variant="destructive" onClick={stopAndScore}>■ Stop</Button>
        )}
        {phase === 'scoring' && <span className="text-sm text-muted-foreground" aria-label="Checking">⏳</span>}
        {phase === 'done' && <Button size="sm" variant="ghost" onClick={reset} aria-label="Reset" title="Reset">↺</Button>}
        <span className="text-[10px] text-muted-foreground ml-auto">{label}</span>
      </div>

      {takeUrl && <audio controls src={takeUrl} className="h-9 w-full" />}

      {/* Compact footer — status notes, settings, legend, notes and credit */}
      <details className="rounded-lg border bg-background/40 px-3 py-1.5 text-[11px] text-muted-foreground" dir="ltr">
        <summary className="cursor-pointer select-none list-none flex items-center gap-1.5 py-0.5">
          <span aria-hidden="true">ⓘ</span>
          <span className="sr-only">Details</span>
          {result && (
            <span className="flex items-center gap-1">
              {result.wrongCount > 0 && <span className="h-1.5 w-1.5 rounded-full bg-destructive" title={`${result.wrongCount} flagged`} />}
              {result.skippedCount > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title={`${result.skippedCount} not reached`} />}
            </span>
          )}
        </summary>
        <div className="mt-2 space-y-1.5 pb-1">
          <p>Recite from memory; the ayah appears as you go. Stop to check.</p>
          {statusNote && <p className="text-destructive">{statusNote}</p>}
          {active && quranLabOn && (quranLabStatus === 'loading' || quranLabStatus === 'idle') && <p>Loading Quran checker…</p>}
          {quranLabOn && quranLabStatus === 'ready' && <p>Quran checker ready.</p>}
          {active && fallbackActive && localAsrStatus === 'loading' && <p>Loading local checker…</p>}
          {active && fallbackActive && localAsrStatus === 'ready' && <p>Local checker ready.</p>}
          {!quranLabOn && <p className="text-amber-700/90">Quran Lab key is not active here; using local fallback. Set NEXT_PUBLIC_QURANLAB_KEY in Vercel for Quran-specific checking.</p>}
          {active && fallbackActive && quranLabOn && <p className="text-amber-700/90">Quran Lab is unavailable right now; using local fallback.</p>}
          {active && signalConfidence != null && <p>Quran Lab signal: {Math.round(signalConfidence * 100)}%</p>}
          {active && <p>Mic: {micLevel > 0.02 ? 'heard' : 'listening'}</p>}
          {result && (
            <p>
              <span className="text-emerald-600">● checked · no flag</span> · <span className="text-destructive">● flagged (not validated yet)</span> · <span className="text-amber-600">● not reached</span> · {Math.round(result.score * 100)}% checked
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
          {required && !result?.passed && <p>Reach 80% (with no flagged words) to continue — retry as many times as you like.</p>}
          <p>Quran text: <a className="underline" href="https://tanzil.net" target="_blank" rel="noreferrer">Tanzil.net</a> (used verbatim). Automatic checking assists memorisation; some checks are not validated yet. A qualified teacher confirms tajweed.</p>
        </div>
      </details>
    </div>
  )
}
