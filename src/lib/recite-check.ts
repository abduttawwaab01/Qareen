// Qareen — recitation verification engine (web).
// Mirrors the mobile app's two honest modes:
//
//  1. Speech-assisted (Chrome/Edge with the Web Speech API): the learner
//     recites from memory while the engine transcribes live in Arabic, then
//     aligns the transcript against the verified ayah word-by-word — marking
//     correct and skipped words and returning an accuracy score.
//
//  2. Guided self-check (browsers without a recognizer): the learner recites
//     aloud, then taps the words they stumbled on; the engine scores the same
//     way. Honest by design — nothing is invented about audio we cannot
//     transcribe offline. Tajweed judgment stays with a qualified teacher.
//
// Either way the score is per-word and transparent — never a fake percentage.

import { normalizeArabic } from "./arabic"

export type WordVerdict = "correct" | "skipped"

export interface WordResult {
  word: string
  verdict: WordVerdict
  heard?: string // what was recognized instead (speech mode)
}

export interface ReciteScore {
  words: WordResult[]
  score: number // 0..1 (correct / expected)
  mistakes: number
  transcript: string
  mode: "speech" | "guided"
}

function lev(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (Math.abs(m - n) > 2) return 3
  const d: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) d[i][0] = i
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[m][n]
}

function wordsMatch(expected: string, heard: string): boolean {
  if (expected === heard) return true
  if (expected.length >= 4 && lev(expected, heard) <= 1) return true // uthmani orthography tolerance
  return false
}

/** Align what was heard against the expected words (LCS with fuzzy equality). */
export function scoreRecitation(expectedWords: string[], spoken: string, mode: "speech" | "guided"): ReciteScore {
  const heard = normalizeArabic(spoken || "")
    .split(/\s+/)
    .filter(Boolean)
  const expected = expectedWords.map((w) => normalizeArabic(w))
  const n = expected.length
  const m = heard.length

  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  const matchedHeard: (number | null)[] = new Array(n).fill(null)
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      lcs[i][j] = wordsMatch(expected[i - 1], heard[j - 1]) ? lcs[i - 1][j - 1] + 1 : Math.max(lcs[i - 1][j], lcs[i][j - 1])
    }
  }
  let i = n
  let j = m
  while (i > 0 && j > 0) {
    if (wordsMatch(expected[i - 1], heard[j - 1]) && lcs[i][j] === lcs[i - 1][j - 1] + 1) {
      matchedHeard[i - 1] = j - 1
      i--
      j--
    } else if (lcs[i - 1][j] >= lcs[i][j - 1]) i--
    else j--
  }

  const words: WordResult[] = expected.map((w, idx) => {
    const hj = matchedHeard[idx]
    if (hj !== null) return { word: w, verdict: "correct" as WordVerdict, heard: heard[hj] }
    return { word: w, verdict: "skipped" as WordVerdict }
  })

  const correct = words.filter((w) => w.verdict === "correct").length
  return {
    words,
    score: n ? correct / n : 1,
    mistakes: n - correct,
    transcript: spoken || "",
    mode,
  }
}

/* ───────────────────── live speech recognition session ───────────────────── */

export function speechRecognitionAvailable(): boolean {
  if (typeof window === "undefined") return false
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export interface ReciteSession {
  mode: "speech"
  start(): Promise<void>
  stop(): Promise<string>
  abort(): void
}

/** Start a live Arabic dictation session (speech mode only). */
export function startSpeechSession(onPartial?: (t: string) => void, onError?: (m: string) => void): ReciteSession {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
  if (!Ctor) throw new Error("SpeechRecognition unavailable")
  const rec = new Ctor()
  rec.lang = "ar-SA"
  rec.continuous = true
  rec.interimResults = true
  rec.maxAlternatives = 1

  let finalText = ""
  let stopped = false
  let endedResolve: ((t: string) => void) | null = null

  rec.onresult = (e: SpeechRecognitionEventLike) => {
    let interim = ""
    for (let k = e.resultIndex; k < e.results.length; k++) {
      const r = e.results[k]
      if (r.isFinal) finalText += (r[0]?.transcript || "") + " "
      else interim += r[0]?.transcript || ""
    }
    onPartial?.((finalText + " " + interim).trim())
  }
  rec.onerror = (e: { error?: string }) => {
    const code = e?.error || "unknown"
    if (code === "not-allowed" || code === "service-not-allowed") onError?.("Microphone access denied — allow the mic to verify recitation")
    else if (code === "no-speech") onError?.("No speech detected — try again closer to the mic")
    else if (code !== "aborted") onError?.("Recognition issue: " + code)
  }
  rec.onend = () => {
    if (!stopped) {
      try {
        rec.start()
      } catch {
        /* restarting too fast */
      }
    } else {
      endedResolve?.(finalText.trim())
    }
  }

  return {
    mode: "speech",
    async start() {
      stopped = false
      rec.start()
      await new Promise((res) => setTimeout(res, 120))
    },
    async stop() {
      stopped = true
      try {
        rec.stop()
      } catch {
        /* already stopped */
      }
      return await new Promise<string>((res) => {
        endedResolve = res
        setTimeout(() => {
          endedResolve = null
          res(finalText.trim())
        }, 1500)
      })
    },
    abort() {
      stopped = true
      endedResolve = null
      try {
        rec.abort()
      } catch {
        /* ignore */
      }
    },
  }
}

/* minimal structural types for the vendor-prefixed Web Speech API */
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
}
