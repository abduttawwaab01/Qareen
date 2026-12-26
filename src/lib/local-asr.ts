// Local in-browser Qur'an ASR (Qur'an-fine-tuned Whisper via Transformers.js).
// No API key, no payment, no server call: runs in a Web Worker on the user's
// device, with the model cached by the browser after the first download.
// Used to display a live Arabic transcript of what the learner is actually
// reciting, and to compare it against the real ayah after they stop.

export type LocalAsrStatus = 'idle' | 'loading' | 'ready' | 'error'

type Pending = {
  resolve: (text: string) => void
  reject: (err: Error) => void
}

// Qur'an-fine-tuned Whisper (tarteel-ai) ONNX builds, in order of preference.
// tiny: ~40 MB q8, fast on phones; base: ~100 MB q8, higher accuracy.
const MODELS = [
  'Sharjeelbaig/whisper-tiny-ar-quran-onnx',
  'Rayen0/whisper-base-ar-quran-onnx',
  'Xenova/whisper-tiny',
]

let worker: Worker | null = null
let status: LocalAsrStatus = 'idle'
let loadPromise: Promise<void> | null = null
let activeModel = MODELS[0]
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
export function getLocalAsrModel() { return activeModel }

function makeWorker(): Worker {
  const code = `
    let transcriber = null;
    async function load(models) {
      const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.web.js');
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      let lastErr;
      for (const model of models) {
        try {
          transcriber = await pipeline('automatic-speech-recognition', model, {
            device: 'wasm',
            dtype: 'q8',
          });
          return model;
        } catch (err) {
          lastErr = err;
          console.warn('[local-asr] model failed:', model, err);
        }
      }
      throw lastErr || new Error('No local speech model could load');
    }
    async function transcribe(audio, language) {
      if (!transcriber) throw new Error('Model not loaded');
      const result = await transcriber(audio, {
        language: language || 'ar',
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: false,
      });
      return typeof result === 'string' ? result : (result?.text || '');
    }
    self.onmessage = async (e) => {
      const msg = e.data || {};
      try {
        if (msg.type === 'load') {
          const model = await load(msg.models || []);
          self.postMessage({ id: msg.id, type: 'loaded', model });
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
    if (msg.type === 'loaded' && msg.model) activeModel = msg.model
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

export async function ensureLocalAsr(): Promise<void> {
  if (status === 'ready' && worker) return
  if (loadPromise) return loadPromise
  loadPromise = (async () => {
    try {
      emit('loading')
      if (!worker) worker = makeWorker()
      const id = String(++msgId)
      await new Promise<void>((resolve, reject) => {
        pending.set(id, { resolve: () => resolve(), reject })
        worker!.postMessage({ id, type: 'load', models: MODELS })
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

export async function transcribePCM(audio: Float32Array, language = 'ar'): Promise<string> {
  await ensureLocalAsr()
  if (!worker) throw new Error('Local ASR not available')
  // Copy because we transfer the buffer.
  const copy = audio.slice()
  const id = String(++msgId)
  return await new Promise<string>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker!.postMessage({ id, type: 'transcribe', audio: copy, language }, [copy.buffer])
  })
}

export async function transcribeLocal(blob: Blob, language = 'ar'): Promise<string> {
  await ensureLocalAsr()
  if (!worker) throw new Error('Local ASR not available')
  const arrayBuf = await blob.arrayBuffer()
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const audioCtx = new AudioCtx({ sampleRate: 16000 })
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0))
    const ch0 = decoded.getChannelData(0)
    let mono: Float32Array
    if (decoded.numberOfChannels > 1) {
      const ch1 = decoded.getChannelData(1)
      mono = new Float32Array(ch0.length)
      for (let i = 0; i < ch0.length; i++) mono[i] = (ch0[i] + ch1[i]) / 2
    } else {
      mono = new Float32Array(ch0)
    }
    const audio = decoded.sampleRate === 16000 ? mono : resample(mono, decoded.sampleRate, 16000)
    return await transcribePCM(audio, language)
  } finally {
    try { await audioCtx.close() } catch { /* ignore */ }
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
  if (worker) { try { worker.terminate() } catch { /* ignore */ } worker = null }
  loadPromise = null
  emit('idle')
}
