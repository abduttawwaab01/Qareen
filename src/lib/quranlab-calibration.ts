// Quran Lab calibration loading (pure — safe in Node checks and the browser).
//
// The thresholds of the documented engine belong to the loaded model. On the
// web the SDK exposes `model.calibration` as a wrapper:
//   {
//     json: <the calibration object (or its text)>,
//     text: <optional JSON text>,
//     sha256, contexts: ["c16_l64", ...],
//     context(name), threshold(context, cls, preset), ...
//   }
// Node / vectors carry the calibration JSON itself (object or string).
// Some builds may hand `json` over as an object, some as a string. The
// wrapper's own `contexts` is just an array of context names, NOT the
// threshold contexts: only a parsed object whose `contexts` is a record of
// context objects (each with `sites`) is a calibration.
// Nothing may be flagged without it — no thresholds are ever written in code.

export type LoadedQuranLabCalibration = { calibration: any; context: string }

function tryParseJson(value: unknown): any | null {
  if (typeof value !== "string") return null
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === "object" ? parsed : null
  } catch {
    return null
  }
}

function isThresholdCalibration(value: unknown): value is { contexts: Record<string, any> } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const contexts = (value as any).contexts
  if (!contexts || typeof contexts !== "object" || Array.isArray(contexts)) return false
  const keys = Object.keys(contexts)
  if (!keys.length) return false
  return keys.every((k) => {
    const ctx = contexts[k]
    return !!ctx && typeof ctx === "object" && !Array.isArray(ctx) && !!ctx.sites && typeof ctx.sites === "object"
  })
}

function extractCalibration(cal: unknown): any | null {
  if (typeof cal === "string") return tryParseJson(cal)
  if (!cal || typeof cal !== "object") return null
  const wrapper = cal as Record<string, unknown>
  if (isThresholdCalibration(wrapper)) return wrapper
  const candidates: unknown[] = [wrapper.json, wrapper.text, wrapper.data]
  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const parsed = tryParseJson(candidate)
      if (isThresholdCalibration(parsed)) return parsed
    } else if (isThresholdCalibration(candidate)) {
      return candidate
    }
  }
  return null
}

/** Parse `model.calibration` (wrapper or raw) and pick the threshold context. */
export function parseQuranLabCalibration(cal: unknown, preferredContext?: string): LoadedQuranLabCalibration | null {
  const parsed = extractCalibration(cal)
  if (!parsed) return null
  const contexts = parsed.contexts as Record<string, unknown>
  const keys = Object.keys(contexts)
  if (!keys.length) return null
  const wanted = [preferredContext, parsed.default_context].find(
    (k): k is string => typeof k === "string" && !!contexts[k],
  )
  const context = wanted || keys[0]
  return { calibration: parsed, context }
}
