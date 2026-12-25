import { NextRequest } from "next/server"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"
import { getSurahAyat } from "@/lib/corpus"
import { splitBismillah } from "@/lib/arabic"
import { scoreRecitation } from "@/lib/recite-check"

// Server-side Qur'an recitation verification (ASR) via OpenRouter's STT endpoint.
// Audio is processed in memory and discarded — never stored or logged.
// Uses OPENROUTER_API_KEY / QAREEN_ASR_API_KEY. Falls back to browser Web Speech
// or guided self-check when unset.

const MAX_AUDIO_BYTES = 10 * 1024 * 1024
// Free-first model strategy (OpenRouter). We prefer :free audio-capable models
// via chat completions, then try STT endpoint models as fallbacks.
// The browser Web Speech + local word-by-word alignment works even when all
// server models fail (no key / no credits / no network).
const FREE_CHAT_AUDIO_MODELS = [
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
]

// STT endpoint models (tried after free chat models). Ordered by Arabic
// recitation quality; discovery adds newer models automatically.
const DEFAULT_MODELS = [
  "openai/gpt-4o-mini-transcribe",
  "openai/whisper-large-v3-turbo",
  "openai/gpt-4o-transcribe",
  "openai/gpt-transcribe",
  "openai/whisper-large-v3",
  "openai/whisper-1",
  "google/gemini-3.5-transcribe",
  "google/chirp-3",
  "assemblyai/universal-3-6-pro",
  "assemblyai/universal-3-5-pro",
  "deepgram/nova-3",
  "mistralai/voxtral-small-transcribe-3-1",
  "mistralai/voxtral-mini-transcribe-3-1",
  "mistralai/voxtral-small-24b-2507-stt",
  "mistralai/voxtral-mini-3b-2507",
  "elevenlabs/scribe-v3",
  "cohere/transcribe-2",
  "qwen/qwen-audio-3.1-asr-flash-filetrans",
  "qwen/qwen-audio-3.1-asr-flash",
  "qwen/qwen3-asr-1.7b",
  "nvidia/nemotron-3.5-asr-streaming-multilingual-0.6b",
  "nvidia/nemotron-3.5-transcribe",
  "inworld/inworld-stt-1.5",
  "x-ai/grok-stt-2.0",
]

let discoveredCache: { models: string[]; at: number } | null = null

function asrKey(): string | null {
  return (
    process.env.QAREEN_ASR_API_KEY ||
    process.env.OPENROUTER_API_KEY ||
    (process.env.QAREEN_ASR_PROVIDER === "openai" ? process.env.OPENAI_API_KEY || null : null)
  )
}

function asrBase(): string {
  const explicit = process.env.QAREEN_ASR_BASE_URL?.trim().replace(/\/$/, "")
  if (explicit) return explicit
  if (process.env.QAREEN_ASR_PROVIDER === "openai") return "https://api.openai.com/v1"
  return "https://openrouter.ai/api/v1"
}

function isOpenRouter(): boolean {
  return asrBase().includes("openrouter.ai")
}

function formatFromMime(mime: string): string {
  const m = (mime || "").toLowerCase()
  if (m.includes("webm")) return "webm"
  if (m.includes("ogg") || m.includes("opus")) return "ogg"
  if (m.includes("mp4") || m.includes("m4a") || m.includes("aac")) return "m4a"
  if (m.includes("wav")) return "wav"
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3"
  if (m.includes("flac")) return "flac"
  return "webm"
}

async function discoverModels(key: string): Promise<string[]> {
  if (discoveredCache && Date.now() - discoveredCache.at < 10 * 60 * 1000) return discoveredCache.models
  const configured = process.env.QAREEN_ASR_MODELS?.split(",").map((s) => s.trim()).filter(Boolean)
  if (configured?.length) {
    discoveredCache = { models: configured, at: Date.now() }
    return configured
  }
  let discovered: string[] = []
  if (isOpenRouter()) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/audio/transcriptions/models", {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      })
      if (res.ok) {
        const json = await res.json() as any
        const list = Array.isArray(json?.data) ? json.data : Array.isArray(json?.models) ? json.models : Array.isArray(json) ? json : []
        discovered = list
          .map((m: any) => String(m?.id || m?.slug || m?.name || "").trim())
          .filter((id: string) => id.includes("/"))
          // prefer explicit non-free/audio models; keep all as fallbacks
      }
    } catch {
      // fall back to static list
    }
  }
  // Ordered: configured/static priorities first, then any discovered extras.
  const ordered = [...new Set([...DEFAULT_MODELS, ...discovered])]
  discoveredCache = { models: ordered, at: Date.now() }
  return ordered
}

const failedModels = new Map<string, number>()
const MODEL_FAIL_COOLDOWN = 3 * 60 * 1000

function recentlyFailed(model: string): boolean {
  const at = failedModels.get(model)
  if (at && Date.now() - at < MODEL_FAIL_COOLDOWN) return true
  if (at) failedModels.delete(model)
  return false
}

function markFailed(model: string, status?: number): void {
  // 401/403/402 = key/credit issues — don't hammer 24 models on every tick.
  if (status === 401 || status === 403 || status === 402) {
    failedModels.set('__auth__', Date.now())
  }
  failedModels.set(model, Date.now())
}

async function transcribeViaChat(args: {
  key: string
  base: string
  model: string
  audioBase64: string
  format: string
  prompt: string
}): Promise<{ text: string | null; status?: number }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${args.key}`,
    "Content-Type": "application/json",
  }
  if (args.base.includes("openrouter.ai")) {
    headers["HTTP-Referer"] = process.env.NEXT_PUBLIC_APP_URL || "https://qareen.app"
    headers["X-Title"] = "Qareen"
  }
  const body = {
    model: args.model,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: `Transcribe this Qur'an recitation audio in Arabic. Return ONLY the Arabic words that were recited, no punctuation, no explanation. Expected ayah (for reference): ${args.prompt}` },
          { type: "input_audio", input_audio: { data: args.audioBase64, format: args.format } },
        ],
      },
    ],
  }
  const res = await fetch(`${args.base}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(35_000),
    cache: "no-store",
  })
  if (!res.ok) {
    markFailed(args.model, res.status)
    return { text: null, status: res.status }
  }
  const json = (await res.json().catch(() => null)) as any
  const content = json?.choices?.[0]?.message?.content
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p: any) => p?.text || "").join(" ") : null
  return { text: typeof text === "string" ? text : null, status: res.status }
}

async function transcribeOnce(args: {
  key: string
  base: string
  model: string
  audioBase64: string
  format: string
  prompt: string
}): Promise<{ text: string | null; status?: number }> {
  const body = {
    model: args.model,
    input_audio: { data: args.audioBase64, format: args.format },
    language: "ar",
    prompt: args.prompt,
    temperature: 0,
    response_format: "json",
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${args.key}`,
    "Content-Type": "application/json",
  }
  if (args.base.includes("openrouter.ai")) {
    headers["HTTP-Referer"] = process.env.NEXT_PUBLIC_APP_URL || "https://qareen.app"
    headers["X-Title"] = "Qareen"
  }
  const res = await fetch(`${args.base}/audio/transcriptions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(35_000),
    cache: "no-store",
  })
  if (!res.ok) {
    markFailed(args.model, res.status)
    // Some providers/models reject unknown params like prompt/temperature/language.
    // Retry once with a minimal body.
    if (res.status === 400 || res.status === 422) {
      const minimal = {
        model: args.model,
        input_audio: { data: args.audioBase64, format: args.format },
        language: "ar",
      }
      const res2 = await fetch(`${args.base}/audio/transcriptions`, {
        method: "POST",
        headers,
        body: JSON.stringify(minimal),
        signal: AbortSignal.timeout(35_000),
        cache: "no-store",
      })
      if (!res2.ok) return { text: null, status: res2.status }
      const j2 = (await res2.json().catch(() => null)) as any
      return { text: typeof j2?.text === "string" ? j2.text : null, status: res2.status }
    }
    return { text: null, status: res.status }
  }
  const json = (await res.json().catch(() => null)) as any
  return { text: typeof json?.text === "string" ? json.text : null, status: res.status }
}

export async function GET() {
  const key = asrKey()
  return ok({ available: !!key, provider: key ? (isOpenRouter() ? "openrouter" : "openai-compatible") : "none" })
}

export async function POST(req: NextRequest) {
  try {
    await requireUser(req)
    const key = asrKey()
    if (!key) return fail("Server recitation check is not configured on this deployment", 503)

    const form = await req.formData()
    const audio = form.get("audio")
    const surahId = Number(form.get("surahId"))
    const ayahNumber = Number(form.get("ayahNumber"))
    if (!(audio instanceof File) || audio.size < 256 || audio.size > MAX_AUDIO_BYTES) {
      return fail("Send a short audio take (under 10 MB)")
    }
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114 || !Number.isInteger(ayahNumber) || ayahNumber < 1) {
      return fail("Invalid ayah reference")
    }
    const ayat = await getSurahAyat(surahId)
    const ayah = ayat.find((a) => a.ayahNumber === ayahNumber)
    if (!ayah?.uthmani) return fail("Ayah not found", 404)

    const split = surahId !== 1 && surahId !== 9 && ayahNumber === 1
    const expected = (split ? splitBismillah(ayah.uthmani).rest : ayah.uthmani) || ayah.uthmani
    const expectedWords = expected.split(/\s+/).filter(Boolean)

    const bytes = Buffer.from(await audio.arrayBuffer())
    const audioBase64 = bytes.toString("base64")
    const format = formatFromMime(audio.type || "")
    const prompt = `Qur'anic Arabic recitation (Hafs). Transcribe only the recited words. Expected ayah: ${expectedWords.join(" ")}`

    const models = await discoverModels(key)
    const base = asrBase()
    let transcript: string | null = null
    let usedModel: string | null = null
    let lastErr = ""

    // 1) Free chat-completions audio models first (no STT billing path).
    const chatModels = (process.env.QAREEN_ASR_CHAT_MODELS?.split(",").map((s) => s.trim()).filter(Boolean) || FREE_CHAT_AUDIO_MODELS)
    for (const model of chatModels) {
      if (recentlyFailed(model)) continue
      if (recentlyFailed('__auth__')) break
      try {
        const attempt = await transcribeViaChat({ key, base, model, audioBase64, format, prompt })
        if (typeof attempt.text === "string" && attempt.text.trim()) {
          transcript = attempt.text
          usedModel = model
          break
        }
        lastErr = "empty"
      } catch (e) {
        markFailed(model)
        lastErr = e instanceof Error ? e.message : "error"
      }
    }

    // 2) STT endpoint models (includes any configured/discovered models).
    for (const model of models.slice(0, 24)) {
      if (transcript) break
      if (recentlyFailed(model)) continue
      if (recentlyFailed('__auth__')) break
      try {
        const attempt = await transcribeOnce({ key, base, model, audioBase64, format, prompt })
        if (typeof attempt.text === "string" && attempt.text.trim()) {
          transcript = attempt.text
          usedModel = model
          break
        }
        // empty transcript = try next model (may have failed silently)
        lastErr = "empty"
      } catch (e) {
        markFailed(model)
        lastErr = e instanceof Error ? e.message : "error"
      }
    }

    if (transcript === null && !recentlyFailed('__auth__')) {
      // Last resort: try OpenAI-compatible multipart shape some providers prefer.
      for (const model of models.slice(0, 12)) {
        if (recentlyFailed(model)) continue
        try {
          const fd = new FormData()
          fd.append("model", model)
          fd.append("file", new File([bytes], `recitation.${format}`, { type: audio.type || "audio/webm" }))
          fd.append("language", "ar")
          fd.append("prompt", prompt)
          fd.append("response_format", "json")
          const headers: Record<string, string> = { Authorization: `Bearer ${key}` }
          if (base.includes("openrouter.ai")) {
            headers["HTTP-Referer"] = process.env.NEXT_PUBLIC_APP_URL || "https://qareen.app"
            headers["X-Title"] = "Qareen"
          }
          const res = await fetch(`${base}/audio/transcriptions`, { method: "POST", headers, body: fd, signal: AbortSignal.timeout(35_000), cache: "no-store" })
          if (!res.ok) continue
          const json = (await res.json().catch(() => null)) as any
          if (typeof json?.text === "string" && json.text.trim()) {
            transcript = json.text
            usedModel = model
            break
          }
        } catch {
          /* try next */
        }
      }
    }

    if (transcript === null) {
      if (recentlyFailed('__auth__')) {
        return fail("OpenRouter audio check needs an active paid balance (at least $0.50). Top up OpenRouter credits, or use live browser checking / guided self-check.", 503)
      }
      return fail("Could not transcribe this take right now — please try again, or use live browser checking", 502)
    }

    const score = scoreRecitation(expectedWords, transcript, "server")
    return ok({ ...score, surahId, ayahNumber, provider: isOpenRouter() ? "openrouter" : "openai-compatible", model: usedModel })
  } catch (err) {
    return handleError(err)
  }
}
