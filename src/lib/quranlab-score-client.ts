// Promise wrapper around the calibrated-engine Web Worker. The worker is
// created per take and terminated when the take finishes, fails or is
// cancelled, so a stale take can never block or overwrite a new attempt.
import type { analyzeTake, TakeAnalysis } from "./quranlab-engine"

type AnalyzeOpts = Parameters<typeof analyzeTake>[0]

export function analyzeTakeOffMainThread(opts: AnalyzeOpts, signal?: AbortSignal): Promise<TakeAnalysis> {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return import("./quranlab-engine").then((m) => m.analyzeTake(opts))
  }
  if (signal?.aborted) return Promise.reject(new DOMException("Checking was cancelled", "AbortError"))

  let worker: Worker
  try {
    worker = new Worker(new URL("../workers/quranlab-score.worker.ts", import.meta.url), { type: "module" })
  } catch {
    // Older/restricted browsers: still keep the page responsive by yielding a
    // frame first, then running the exact same pure engine.
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        import("./quranlab-engine")
          .then((m) => resolve(m.analyzeTake(opts)))
          .catch(reject)
      }, 0)
    })
  }

  return new Promise<TakeAnalysis>((resolve, reject) => {
    const id = 1
    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort)
      worker.terminate()
    }
    const onAbort = () => {
      cleanup()
      reject(new DOMException("Checking was cancelled", "AbortError"))
    }
    signal?.addEventListener("abort", onAbort, { once: true })
    worker.onmessage = (event: MessageEvent<{ id: number; result?: TakeAnalysis; error?: string }>) => {
      if (event.data?.id !== id) return
      cleanup()
      if (event.data.error || !event.data.result) reject(new Error(event.data.error || "Recitation scoring failed"))
      else resolve(event.data.result)
    }
    worker.onerror = (event) => {
      cleanup()
      reject(new Error(event.message || "Recitation scoring worker failed"))
    }
    worker.postMessage({ id, opts })
  })
}
