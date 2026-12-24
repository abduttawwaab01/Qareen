import { NextRequest } from "next/server"
import { requireUser } from "@/lib/auth"
import { fail, handleError, ok } from "@/lib/server-utils"
import { getSurahAyat } from "@/lib/corpus"
import { splitBismillah } from "@/lib/arabic"
import { scoreRecitation } from "@/lib/recite-check"

// Optional higher-accuracy Arabic ASR (OpenAI transcription with an expected-ayah
// prompt). Audio is processed in memory and discarded — never stored or logged.
// Without QAREEN_ASR_API_KEY / OPENAI_API_KEY the client uses browser Web Speech
// or guided self-check instead.

const MAX_AUDIO_BYTES = 8 * 1024 * 1024

function asrKey(): string | null {
  return process.env.QAREEN_ASR_API_KEY || process.env.OPENAI_API_KEY || null
}

export async function GET() {
  return ok({ available: !!asrKey(), provider: asrKey() ? "server" : "none" })
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser(req)
    const key = asrKey()
    if (!key) return fail("Server recitation check is not configured on this deployment", 503)

    const form = await req.formData()
    const audio = form.get("audio")
    const surahId = Number(form.get("surahId"))
    const ayahNumber = Number(form.get("ayahNumber"))
    if (!(audio instanceof File) || audio.size < 256 || audio.size > MAX_AUDIO_BYTES) {
      return fail("Send a short audio take (under 8 MB)")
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

    const upstream = new FormData()
    upstream.append("file", audio, audio.name || "recitation.webm")
    upstream.append("model", process.env.QAREEN_ASR_MODEL || "gpt-4o-mini-transcribe")
    upstream.append("language", "ar")
    upstream.append("temperature", "0")
    upstream.append("prompt", `Qur'anic Arabic recitation. Expected verified ayah: ${expectedWords.join(" ")}`)

    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: upstream,
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    })
    if (!res.ok) return fail("Could not transcribe this take right now — try again or use live speech check", 502)
    const json = (await res.json()) as { text?: string }
    const transcript = typeof json.text === "string" ? json.text : ""
    const score = scoreRecitation(expectedWords, transcript, "server")
    return ok({ ...score, surahId, ayahNumber, checkedBy: user.id })
  } catch (err) {
    return handleError(err)
  }
}
