// Local in-browser Qur'an ASR using Whisper via transformers.js (no API key).
// Runs in a Web Worker, downloads model once (cached by browser).
// Used as a fallback when Web Speech API is unavailable/unreliable.

export type LocalAsrStatus = 'idle' | 'loading' | 'ready' | 'error'

type Pending = {
  resolve: (text: string) => void
  reject: (err: Error) => void
}

let worker: Worker | null = null
let status: LocalAsrStatus = 'idle'
let loadPromise: Promise<void> | null = null
const pending = new Map<string, Pending>()
let msgId = 0
const listeners = new Set<(s: LocalAsrStatus, detail?: string) => void>()

function emit(s: LocalAsrStatus, detail?: string) {
  status = s
  listeners.forEach((fn) => fn(s, detail))
}

export function onLocalAsrStatus(fn: (s: LocalAsrStatus, detail?: string) => void) {
  listeners.add(fn)
  fn(status)
  return () => { listeners.delete(fn) }
}

export function getLocalAsrStatus() { return status }

function makeWorker(): Worker {
  const code = `
    let transcriber = null;
    async function load(model) {
      const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
      env.allowLocalModels = false;
      // Use WASM for broad compatibility (WebGPU when available is faster but less reliable).
      transcriber = await pipeline('automatic-speech-recognition', model, {
        device: 'wasm',
        dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
      });
      return true;
    }
    async function transcribe(audio, language) {
      if (!transcriber) throw new Error('Model not loaded');
      const result = await transcriber(audio, {
        language: language || 'arabic',
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: false,
      });
      const text = typeof result === 'string' ? result : (result?.text || '');
      return text;
    }
    self.onmessage = async (e) => {
      const msg = e.data || {};
      try {
        if (msg.type === 'load') {
          await load(msg.model || 'Xenova/whisper-tiny');
          self.postMessage({ id: msg.id, type: 'loaded' });
        } else if (msg.type === 'transcribe') {
          const text = await transcribe(msg.audio, msg.language);
          self.postMessage({ id: msg.id, type: 'result', text });
        }
      } catch (err) {
        self.postMessage({ id: msg.id, type: 'error', error: String(err?.message || err) });
      }
    };
  `
  const blob = new Blob([code], { type: 'application/javascript' })
  const url = URL.createObjectURL(blob)
  const w = new Worker(url, { type: 'module' })
  w.onmessage = (e) => {
    const msg = e.data || {}
    const p = pending.get(msg.id)
    if (!p) return
    pending.delete(msg.id)
    if (msg.type === 'error') p.reject(new Error(msg.error || 'ASR error'))
    else p.resolve(msg.text ?? '')
  }
  w.onerror = (e) => {
    const err = new Error(e.message || 'Local ASR worker error')
    for (const [id, p] of pending) { p.reject(err); pending.delete(id) }
    emit('error', err.message)
  }
  return w
}

export async function ensureLocalAsr(model = 'Xenova/whisper-tiny'): Promise<void> {
  if (status === 'ready' && worker) return
  if (loadPromise) return loadPromise
  loadPromise = (async () => {
    try {
      emit('loading')
      if (!worker) worker = makeWorker()
      const id = String(++msgId)
      await new Promise<void>((resolve, reject) => {
        pending.set(id, { resolve: () => resolve(), reject })
        worker!.postMessage({ id, type: 'load', model })
      })
      emit('ready')
    } catch (e) {
      emit('error', e instanceof Error ? e.message : 'Failed to load local speech engine')
      loadPromise = null
      throw e
    }
  })()
  return loadPromise
}

export async function transcribeLocal(blob: Blob, language = 'arabic'): Promise<string> {
  await ensureLocalAsr()
  if (!worker) throw new Error('Local ASR not available')
  // Convert blob to Float32Array PCM at 16kHz using AudioContext
  const arrayBuf = await blob.arrayBuffer()
  const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)({ sampleRate: 16000 })
  try {
    // decodeAudioData needs a copy in some browsers
    const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0))
    // mix to mono
    const ch0 = decoded.getChannelData(0)
    let mono: Float32Array
    if (decoded.numberOfChannels > 1) {
      const ch1 = decoded.getChannelData(1)
      mono = new Float32Array(ch0.length)
      for (let i = 0; i < ch0.length; i++) mono[i] = (ch0[i] + ch1[i]) / 2
    } else {
      mono = new Float32Array(ch0)
    }
    // resample to 16kHz if needed
    let audio = mono
    if (decoded.sampleRate !== 16000) {
      audio = resample(mono, decoded.sampleRate, 16000)
    }
    const id = String(++msgId)
    return await new Promise<string>((resolve, reject) => {
      pending.set(id, { resolve, reject })
      worker!.postMessage({ id, type: 'transcribe', audio, language }, [audio.buffer])
    })
  } finally {
    try { await audioCtx.close() } catch {}
  }
}

function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input
  const ratio = from / to
  const outLen = Math.round(input.length / ratio)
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

export function terminateLocalAsr() {
  if (worker) { try { worker.terminate() } catch {} worker = null }
  loadPromise = null
  emit('idle')
}
