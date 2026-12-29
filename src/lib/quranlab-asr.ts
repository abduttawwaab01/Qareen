// Quran Lab TajweedFormer web SDK integration (browser-only).
//
// Uses Quran Lab's web SDK (script loader) to run Quran-specific recitation
// recognition in the browser. The SDK returns decoded Quranic token ids/timing,
// whole-take CTC heads, and reference units for the ayah being recited.
//
// Correctness judgement is built on the documented calibrated engine
// (src/lib/quranlab-engine.ts, per sdk.quranlab.ai/docs/engine) and never on a
// diff of decoded text/tokens against the ayah. Decoded text is only a
// secondary "what was heard" fallback.
//
// Web key is origin-locked (public by design). Configure via
// NEXT_PUBLIC_QURANLAB_KEY. When absent or unavailable, callers fall back to
// local Whisper / Web Speech / server ASR engines.

import { formatDecodedArabic } from "./arabic-transcript"
import { parseQuranLabCalibration } from "./quranlab-calibration"

export type QuranLabStatus = "idle" | "loading" | "ready" | "error" | "unavailable"

export type QuranLabDecodedToken = { id: number; name: string; firstMs: number; peakMs: number; lastMs: number; confidence: number }
export type QuranLabDecodedWord = { index: number; text: string; tokens: QuranLabDecodedToken[]; [k: string]: unknown }
export type QuranLabDecoded = { text?: string; tokens?: QuranLabDecodedToken[]; words?: QuranLabDecodedWord[]; settled?: number; isFinal?: boolean; [k: string]: unknown }

export type QuranLabChunk = {
  text: string
  settledCount: number
  isFinal: boolean
  decoded: QuranLabDecoded | null
  tokenIds: number[]
}

type ChunkHandler = (chunk: QuranLabChunk) => void

type QuranLabGlobal = {
  TajweedClient?: { create(opts: { key: string }): Promise<QuranLabClient> }
}

type QuranLabClient = {
  model(opts?: { version?: string }): Promise<QuranLabModel>
  prefetch?(opts?: any): Promise<void>
  close?(): Promise<void>
}

export type QuranLabReferenceUnits = { units: number[]; words: number[]; wordCount?: number; [k: string]: unknown }

type QuranLabModel = {
  session(opts?: { sampleRate?: number; context?: string; endOnSilenceMs?: number; topK?: number; heads?: string[]; onChunk?: (chunk: any) => void; onEvent?: (ev: any) => void }): Promise<QuranLabSession>
  reference?: {
    fetch?(): Promise<void>
    units?(surah: number, ayah: number): QuranLabReferenceUnits | Promise<QuranLabReferenceUnits>
  }
  calibration?: unknown
  tokens?: unknown
  sampleClips?: unknown[]
  close?(): Promise<void>
}

export type QuranLabHead = { frames: number; classes: number; values: Float32Array | ArrayLike<number>; kind?: string; name?: string; frameMs?: number }

type QuranLabHeads = {
  get?(name: string): QuranLabHead | null
  names?: string[]
}

type QuranLabSession = {
  chunks?: AsyncIterable<any>
  push(samples: Float32Array): void
  finish(): Promise<QuranLabHeads | any>
  cancel?(): Promise<void>
  reportRecited?(surah: number, from: number, to: number, report?: any): void
}

export type QuranLabFinishResult = {
  text: string
  decoded: QuranLabDecoded | null
  heads: Record<string, QuranLabHead> | null
  raw: any
}

export type QuranLabTake = {
  pushPcm(samples16k: Float32Array): void
  finish(): Promise<QuranLabFinishResult>
  cancel(): Promise<void>
  reportRecited(surah: number, from: number, to: number, report?: any): void
}

const LOADER_SRC = "https://web.quranlab.ai/4/loader.js"

let status: QuranLabStatus = "idle"
let statusDetail = ""
let loadPromise: Promise<QuranLabModel> | null = null
let client: QuranLabClient | null = null
let model: QuranLabModel | null = null
const listeners = new Set<(s: QuranLabStatus, detail?: string) => void>()
const referenceFetched = new Set<number>()

function emit(s: QuranLabStatus, detail = "") {
  status = s
  statusDetail = detail
  listeners.forEach((fn) => fn(s, detail))
}

export function getQuranLabStatus() { return { status, detail: statusDetail } }
export function onQuranLabStatus(fn: (s: QuranLabStatus, detail?: string) => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export function quranLabConfigured(): boolean {
  return !!process.env.NEXT_PUBLIC_QURANLAB_KEY
}

function getGlobal(): QuranLabGlobal | null {
  if (typeof window === "undefined") return null
  const w = window as any
  return (w.QuranLab || w.quranlab || null) as QuranLabGlobal | null
}

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"))
  if (getGlobal()?.TajweedClient) return Promise.resolve()
  const existing = document.querySelector(`script[data-quranlab-loader="1"]`) as HTMLScriptElement | null
  if (existing) {
    return new Promise((resolve, reject) => {
      if (getGlobal()?.TajweedClient) return resolve()
      existing.addEventListener("load", () => resolve(), { once: true })
      existing.addEventListener("error", () => reject(new Error("Failed to load Quran Lab SDK")), { once: true })
    })
  }
  return new Promise((resolve, reject) => {
    const s = document.createElement("script")
    s.src = LOADER_SRC
    s.async = true
    s.crossOrigin = "anonymous"
    s.dataset.quranlabLoader = "1"
    s.onload = () => resolve()
    s.onerror = () => reject(new Error("Failed to load Quran Lab SDK"))
    document.head.appendChild(s)
  })
}

export async function ensureQuranLab(): Promise<QuranLabModel> {
  const key = process.env.NEXT_PUBLIC_QURANLAB_KEY
  if (!key) {
    emit("unavailable", "No Quran Lab key configured")
    throw new Error("Quran Lab key not configured")
  }
  if (model && status === "ready") return model
  if (loadPromise) return loadPromise
  loadPromise = (async () => {
    try {
      emit("loading", "Loading Quran recitation engine…")
      await loadScript()
      const g = getGlobal()
      if (!g?.TajweedClient?.create) throw new Error("Quran Lab SDK unavailable on this page")
      emit("loading", "Preparing Quran recitation model (first use may download ~55MB)…")
      client = await g.TajweedClient.create({ key })
      // Prefetch is optional but warms the model cache; ignore failures.
      try { await client.prefetch?.() } catch {}
      model = await client.model()
      emit("ready", "Quran recitation engine ready")
      return model
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Quran Lab unavailable"
      emit("error", msg)
      loadPromise = null
      model = null
      throw e
    }
  })()
  return loadPromise
}

export function getQuranLabModel(): QuranLabModel | null { return model }

export function getQuranLabCalibration(preferredContext?: string): { calibration: any; context: string } | null {
  const m = model as any
  return parseQuranLabCalibration(m?.calibration, preferredContext)
}

export async function getQuranLabReferenceUnits(surah: number, ayah: number): Promise<QuranLabReferenceUnits | null> {
  const m = model || await ensureQuranLab().catch(() => null)
  if (!m?.reference?.units) return null
  try {
    if (!referenceFetched.has(surah)) {
      await m.reference.fetch?.()
      referenceFetched.add(surah)
    }
    const out = await m.reference.units(surah, ayah)
    if (out && Array.isArray(out.units) && Array.isArray(out.words)) return out as QuranLabReferenceUnits
  } catch (e) {
    console.warn("[QuranLab] reference unavailable", e)
  }
  return null
}

function normalizeChunk(chunk: any): QuranLabChunk {
  const d = (chunk?.decoded || chunk || null) as QuranLabDecoded | null
  const tokenIds = Array.isArray(d?.tokens) ? d!.tokens!.map((t: any) => Number(t?.id)).filter((n: number) => Number.isFinite(n)) : []
  const settledCount = typeof d?.settled === "number" ? d!.settled! : tokenIds.length
  const isFinal = !!d?.isFinal
  // Secondary display-only text (never used for judgement).
  let text = ""
  try { text = formatDecodedArabic(d).trim() } catch { text = String(d?.text || "").trim() }
  return { text, settledCount, isFinal, decoded: d, tokenIds }
}

// The whole-take heads the documented engine may read (docs/engine): the two
// CTC heads it fuses plus the timing/gemination/qalqalah heads we request for
// this build. `log_probs` and `inter1_log_probs` are mandatory.
export const QURANLAB_REQUESTED_HEADS = [
  "log_probs",
  "inter1_log_probs",
  "timing_log_probs",
  "gem",
  "attr_qalqalah",
] as const

function headsToRecord(heads: any): Record<string, QuranLabHead> | null {
  if (!heads) return null
  const out: Record<string, QuranLabHead> = {}
  const names: string[] = Array.isArray(heads.names)
    ? heads.names
    : typeof heads.get === "function"
      ? [...QURANLAB_REQUESTED_HEADS]
      : Array.from(new Set([...QURANLAB_REQUESTED_HEADS, ...Object.keys(heads)]))
  for (const name of names) {
    try {
      const h = typeof heads.get === "function" ? heads.get(name) : heads[name]
      if (h && h.values && typeof h.frames === "number") out[name] = h as QuranLabHead
    } catch {}
  }
  return Object.keys(out).length ? out : null
}

export async function startQuranLabTake(onChunk: ChunkHandler): Promise<QuranLabTake> {
  const m = await ensureQuranLab()
  let latest: QuranLabChunk = { text: "", settledCount: 0, isFinal: false, decoded: null, tokenIds: [] }
  let finished = false
  let cancelled = false

  // The hosted web session computes the six feedback heads by default
  // (log_probs, inter1_log_probs, timing_log_probs, gem, attr_qalqalah, conf).
  // Pin the session to the loaded calibration's context so the engine reads
  // the thresholds fitted for the context the take actually ran in.
  const cal = parseQuranLabCalibration((m as any)?.calibration)
  const session = await m.session({
    sampleRate: 16000,
    ...(cal?.context ? { context: cal.context } : {}),
    // Ask for the whole-take heads explicitly (docs/engine); finish() returns
    // them once the take has ended, never judged from live chunks.
    heads: [...QURANLAB_REQUESTED_HEADS],
    onChunk: (chunk: any) => {
      if (cancelled) return
      const normalized = normalizeChunk(chunk)
      latest = normalized
      onChunk(normalized)
    },
  })

  // Drain async chunks if exposed by the SDK build.
  if (session.chunks && typeof (session.chunks as any)[Symbol.asyncIterator] === "function") {
    void (async () => {
      try {
        for await (const chunk of session.chunks as AsyncIterable<any>) {
          if (cancelled) break
          const normalized = normalizeChunk(chunk)
          latest = normalized
          onChunk(normalized)
        }
      } catch { /* stream ended/cancelled */ }
    })()
  }

  return {
    pushPcm(samples16k: Float32Array) {
      if (finished || cancelled) return
      try { session.push(samples16k.length ? samples16k.slice() : samples16k) } catch (e) { console.warn("[QuranLab] push failed", e) }
    },
    async finish() {
      if (finished) return { text: latest.text, decoded: latest.decoded, heads: null, raw: null }
      finished = true
      try {
        const out = await session.finish()
        const heads = headsToRecord(out)
        // Some builds may expose decoded on the finished heads object/result.
        const decoded = (out?.decoded || latest.decoded || null) as QuranLabDecoded | null
        const text = latest.text || (decoded ? formatDecodedArabic(decoded).trim() : "")
        return { text, decoded, heads, raw: out }
      } catch (e) {
        console.warn("[QuranLab] finish failed", e)
        return { text: latest.text, decoded: latest.decoded, heads: null, raw: null }
      }
    },
    async cancel() {
      if (finished || cancelled) return
      cancelled = true
      finished = true
      try { await session.cancel?.() } catch { /* ignore */ }
    },
    reportRecited(surah: number, from: number, to: number, report?: any) {
      try { session.reportRecited?.(surah, from, to, report) } catch (e) { console.warn("[QuranLab] reportRecited failed", e) }
    },
  }
}
