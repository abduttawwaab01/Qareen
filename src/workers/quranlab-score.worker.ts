// Runs the calibrated whole-take CTC engine off the main thread so checking
// never freezes word highlighting, scrolling or the checking indicator.
import { analyzeTake, type TakeAnalysis } from "../lib/quranlab-engine"

type Request = { id: number; opts: Parameters<typeof analyzeTake>[0] }

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, opts } = event.data
  try {
    const result: TakeAnalysis = analyzeTake(opts)
    ;(self as unknown as Worker).postMessage({ id, result })
  } catch (e) {
    const message = e instanceof Error ? e.message : "Recitation scoring failed"
    ;(self as unknown as Worker).postMessage({ id, error: message })
  }
}
