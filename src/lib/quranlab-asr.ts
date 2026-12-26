// Quran Lab TajweedFormer web SDK integration (browser-only).
//
// Uses Quran Lab's web SDK (script loader) to run Quran-specific recitation
// recognition in the browser. The SDK returns decoded Quranic sounds/words,
// timing and confidence while the learner recites. Correctness is decided by
// Qareen's own comparison engine (this SDK does not judge recitation).
//
// Web key is origin-locked (public by design). Configure via
// NEXT_PUBLIC_QURANLAB_KEY. When absent or unavailable, callers fall back to
// the existing local Whisper / Web Speech / server ASR engines.

import { formatDecodedArabic } from "./arabic-transcript"

export type QuranLabStatus = 'idle' | 'loading' | 'ready' | 'error' | 'unavailable'

type ChunkHandler = (text: string, settledCount: number, isFinal: boolean) => void

type QuranLabGlobal = {
  TajweedClient?: {
    create(opts: { key: string }): Promise<QuranLabClient>
  }
}

type QuranLabClient = {
  model(opts?: { version?: string }): Promise<QuranLabModel>
  close?(): Promise<void>
}

type QuranLabModel = {
  session(opts?: { sampleRate?: number; context?: string; endOnSilenceMs?: number; topK?: number; onChunk?: (chunk: any) => void; onEvent?: (ev: any) => void }): Promise<QuranLabSession>
  listen?(opts?: any): Promise<QuranLabSession>
  reference?: any
  tokens?: any
  close?(): Promise<void>
}

type QuranLabSession = {
  chunks?: AsyncIterable<any>
  events?: AsyncIterable<any>
  push(samples: Float32Array): void
  finish(): Promise<any>
  cancel?(): Promise<void>
  reportRecited?(surah: number, from: number, to: number, report?: any): void
}

export type QuranLabTake = {
  pushPcm(samples16k: Float32Array): void
  finish(): Promise<string>
  cancel(): Promise<void>
}

const LOADER_SRC = 'https://web.quranlab.ai/4/loader.js'

let status: QuranLabStatus = 'idle'
let statusDetail = ''
let loadPromise: Promise<void> | null = null
let client: QuranLabClient | null = null
let model: QuranLabModel | null = null
const listeners = new Set<(s: QuranLabStatus, detail?: string) => void>()

function emit(s: QuranLabStatus, detail = '') {
  status = s
  statusDetail = detail
  listeners.forEach((fn) => fn(s, detail))
}

export function getQuranLabStatus() {
  return { status, detail: statusDetail }
}

export function onQuranLabStatus(fn: (s: QuranLabStatus, detail?: string) => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function quranLabConfigured(): boolean {
  return !!process.env.NEXT_PUBLIC_QURANLAB_KEY
}

function getGlobal(): QuranLabGlobal | null {
  if (typeof window === 'undefined') return null
  const w = window as any
  return (w.QuranLab || w.quranlab || null) as QuranLabGlobal | null
}

function loadScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (getGlobal()?.TajweedClient) return Promise.resolve()
  const existing = document.querySelector(`script[data-quranlab-loader="1"]`) as HTMLScriptElement | null
  if (existing) {
    return new Promise((resolve, reject) => {
      if (getGlobal()?.TajweedClient) return resolve()
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Failed to load Quran Lab SDK')), { once: true })
    })
  }
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = LOADER_SRC
    s.async = true
    s.crossOrigin = 'anonymous'
    s.dataset.quranlabLoader = '1'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Failed to load Quran Lab SDK'))
    document.head.appendChild(s)
  })
}

export async function ensureQuranLab(): Promise<QuranLabModel> {
  const key = process.env.NEXT_PUBLIC_QURANLAB_KEY
  if (!key) {
    emit('unavailable', 'No Quran Lab key configured')
    throw new Error('Quran Lab key not configured')
  }
  if (model && status === 'ready') return model
  if (loadPromise) {
    await loadPromise
    if (model) return model
  }
  loadPromise = (async () => {
    try {
      emit('loading', 'Loading Quran recitation engine…')
      await loadScript()
      const g = getGlobal()
      if (!g?.TajweedClient?.create) throw new Error('Quran Lab SDK unavailable on this page')
      emit('loading', 'Preparing Quran recitation model (first use may download ~55MB)…')
      client = await g.TajweedClient.create({ key })
      model = await client.model()
      emit('ready', 'Quran recitation engine ready')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Quran Lab unavailable'
      emit('error', msg)
      loadPromise = null
      throw e
    }
  })()
  await loadPromise
  if (!model) throw new Error('Quran Lab model not ready')
  return model
}

function textFromChunk(chunk: any): { text: string; settledCount: number; isFinal: boolean } {
  const d = chunk?.decoded || chunk
  // decoded.text is space-separated CTC token names ("ب i س م i | …");
  // reconstruct joined Arabic words for display and word-by-word comparison.
  const text = formatDecodedArabic(d)
  const settledCount = typeof d?.settled === 'number' ? d.settled : (Array.isArray(d?.tokens) ? d.tokens.length : 0)
  const isFinal = !!d?.isFinal
  return { text: text.trim(), settledCount, isFinal }
}

export async function startQuranLabTake(onChunk: ChunkHandler): Promise<QuranLabTake> {
  const m = await ensureQuranLab()
  let latestText = ''
  let finished = false
  let cancelled = false

  const session = await m.session({
    sampleRate: 16000,
    onChunk: (chunk: any) => {
      if (cancelled) return
      const { text, settledCount, isFinal } = textFromChunk(chunk)
      if (text) {
        latestText = text
        onChunk(text, settledCount, isFinal)
      }
    },
  })

  // Also drain async chunks if provided (some SDK builds expose this)
  if (session.chunks && typeof (session.chunks as any)[Symbol.asyncIterator] === 'function') {
    void (async () => {
      try {
        for await (const chunk of session.chunks as AsyncIterable<any>) {
          if (cancelled) break
          const { text, settledCount, isFinal } = textFromChunk(chunk)
          if (text) {
            latestText = text
            onChunk(text, settledCount, isFinal)
          }
        }
      } catch {
        /* stream ended/cancelled */
      }
    })()
  }

  return {
    pushPcm(samples16k: Float32Array) {
      if (finished || cancelled) return
      try {
        // session.push expects mono float samples; copy to avoid detached buffer issues.
        session.push(samples16k.length ? samples16k.slice() : samples16k)
      } catch (e) {
        console.warn('[QuranLab] push failed', e)
      }
    },
    async finish() {
      if (finished) return latestText
      finished = true
      try {
        const out = await session.finish()
        const finalText = typeof out?.text === 'string' ? out.text.trim() : (textFromChunk(out).text || latestText)
        if (finalText) latestText = finalText
      } catch (e) {
        console.warn('[QuranLab] finish failed', e)
      }
      return latestText
    },
    async cancel() {
      if (finished || cancelled) return
      cancelled = true
      finished = true
      try { await session.cancel?.() } catch { /* ignore */ }
    },
  }
}
