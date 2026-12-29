// Qareen — recitation verification engine (web & optional server ASR).
//
// The engine aligns spoken Arabic against the verified Uthmani ayah word by
// word and flags every word as:
//   • correct  — heard in the right order (orthography-normalised),
//   • wrong    — a different word was heard in that position,
//   • skipped  — the word was not heard.
//
// Three honest verification modes, in order of accuracy:
//  1. "server" — optional server-side Arabic ASR (QAREEN_ASR_API_KEY /
//     OPENAI_API_KEY). Audio is processed transiently and never stored.
//  2. "speech" — Chrome/Edge Web Speech API live Arabic dictation.
//  3. "guided" — browsers without a recogniser: the learner recites aloud and
//     taps every word they stumbled on. Nothing is invented about audio we
//     cannot transcribe.
//
// A recitation is "tally" (passed) only when every expected word is correct.
// Tajweed beauty remains the work of a qualified teacher — this checks the
// words and their order, transparently.

import { normalizeArabic } from "./arabic"

export type WordVerdict = "correct" | "wrong" | "skipped" | "unjudged"
export type ReciteMode = "speech" | "guided" | "server"

export interface WordResult {
  word: string
  verdict: WordVerdict
  heard?: string // recognised word in this position (speech / server mode)
}

export interface ReciteScore {
  words: WordResult[]
  score: number // 0..1 (correct / expected)
  mistakes: number
  wrongCount: number
  skippedCount: number
  extraHeardCount: number
  passed: boolean // passed the recitation check (see ReciteCheck pass rule)
  transcript: string
  mode: ReciteMode
  /** Engine flagged words whose calibration check is not validated yet. */
  unvalidated?: boolean
  /** Heard, but not judged (no calibrated engine run) — no score/mistakes. */
  unjudged?: boolean
}

/** Recitation-specific folding on top of the search normaliser. */
export function normalizeForRecitation(input: string): string {
  return normalizeArabic(input)
    // Common orthographic differences that are identical in spoken recitation.
    .replace(/[ةه]/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[ــ]/g, "")
    // Punctuation / pause marks ASR sometimes emits between words.
    .replace(/[،,؟?!.؛:؛«»()\[\]"'“”]/g, " ")
    // لِلَّهِ ("to Allah") and ٱللَّهِ ("Allah") are the same spoken word.
    .replace(/^لله/, "الله")
    // Some ASR engines transcribe long vowels differently.
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
}

function editDistance(a: string, b: string, maxCost = 4): number {
  const m = a.length
  const n = b.length
  if (Math.abs(m - n) > maxCost) return maxCost + 1
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = new Array<number>(n + 1)
    cur[0] = i
    let rowMin = cur[0]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (cur[j] < rowMin) rowMin = cur[j]
    }
    if (rowMin > maxCost) return maxCost + 1
    prev = cur
  }
  return prev[n]
}

/** Orthography-tolerant word similarity in 0..1. */
export function wordSimilarity(expected: string, heard: string): number {
  if (expected === heard) return 1
  if (!expected || !heard) return 0
  const maxLen = Math.max(expected.length, heard.length)
  const budget = Math.max(2, Math.ceil(maxLen * 0.4))
  const d = editDistance(expected, heard, budget)
  const sim = Math.max(0, 1 - d / maxLen)
  // Web Speech often splits or attaches a prefix particle or definite article.
  const shorter = expected.length < heard.length ? expected : heard
  const longer = expected.length < heard.length ? heard : expected
  if (shorter.length >= 3 && longer.startsWith(shorter) && longer.length - shorter.length <= 3) {
    return Math.max(sim, 0.86)
  }
  return sim
}

function wordsMatch(expected: string, heard: string): boolean {
  if (expected === heard) return true
  const sim = wordSimilarity(expected, heard)
  const threshold = expected.length >= 5 ? 0.72 : expected.length >= 3 ? 0.75 : 1
  return sim >= threshold
}

/** Global word alignment (Needleman–Wunsch) with explicit substitutions. */
export function scoreRecitation(expectedWords: string[], spoken: string, mode: ReciteMode): ReciteScore {
  const heard = normalizeForRecitation(spoken || "")
    .split(/\s+/)
    .filter(Boolean)
  const expected = expectedWords.map((w) => normalizeForRecitation(w)).filter(Boolean)
  const n = expected.length
  const m = heard.length

  // Alignment scores: exact/fuzzy match strongly rewarded; a wrong word costs
  // slightly more than a skip so a misrecitation is flagged as "wrong" when a
  // plausible spoken word occupies that position.
  const sim = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      sim[i][j] = wordSimilarity(expected[i - 1], heard[j - 1])
      const match = wordsMatch(expected[i - 1], heard[j - 1]) ? 2 + sim[i][j] : -1.5 + sim[i][j]
      dp[i][j] = Math.max(dp[i - 1][j - 1] + match, dp[i - 1][j] - 1, dp[i][j - 1] - 1)
    }
  }

  const matchedHeard: (number | null)[] = new Array(n).fill(null)
  const verdicts: WordVerdict[] = new Array(n).fill("skipped")
  let i = n
  let j = m
  while (i > 0 && j > 0) {
    const s = sim[i][j]
    const match = wordsMatch(expected[i - 1], heard[j - 1]) ? 2 + s : -1.5 + s
    const isDiag = dp[i][j] === dp[i - 1][j - 1] + match
    const isUp = dp[i][j] === dp[i - 1][j] - 1
    if (isDiag && (!isUp || match >= -1)) {
      matchedHeard[i - 1] = j - 1
      verdicts[i - 1] = match > 0 ? "correct" : "wrong"
      i--
      j--
    } else if (isUp) i--
    else j--
  }

  const words: WordResult[] = expectedWords
    .map((w, idx) => ({ word: w, idx }))
    .filter((w) => normalizeForRecitation(w.word).length > 0)
    .map((w) => ({
      word: w.word,
      verdict: verdicts[w.idx] ?? "skipped",
      heard: matchedHeard[w.idx] != null ? heard[matchedHeard[w.idx]!] : undefined,
    }))

  const correct = words.filter((w) => w.verdict === "correct").length
  const wrongCount = words.filter((w) => w.verdict === "wrong").length
  const skippedCount = words.filter((w) => w.verdict === "skipped").length
  const matchedIndices = new Set(matchedHeard.filter((x): x is number => x !== null))
  const extraHeardCount = m - matchedIndices.size
  const mistakes = n - correct
  const hasTranscript = mode === "guided" || (spoken || "").trim().length > 0

  return {
    words,
    score: n ? correct / n : 1,
    mistakes,
    wrongCount,
    skippedCount,
    extraHeardCount,
    passed: hasTranscript && mistakes === 0,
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
export function startSpeechSession(
  onPartial?: (t: string) => void,
  onError?: (m: string, fatal?: boolean) => void,
  expectedWords?: string[],
): ReciteSession {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
  if (!Ctor) throw new Error("SpeechRecognition unavailable")

  const LANGS = ["ar-SA", "ar", "ar-EG", "ar-KW", "ar-AE"]
  let langIdx = 0
  let rec = new Ctor()
  let finalText = ""
  let stopped = false
  let restartTimer: number | null = null
  let endedResolve: ((t: string) => void) | null = null
  let fatalError = false
  let gotAnyResult = false

  const configure = (r: SpeechRecognitionLike) => {
    r.lang = LANGS[Math.min(langIdx, LANGS.length - 1)]
    r.continuous = true
    r.interimResults = true
    r.maxAlternatives = 5
  }

  const pickBest = (r: SpeechResultLike): string => {
    const candidates: string[] = []
    for (let i = 0; i < Math.min(r.length || 1, 5); i++) {
      const t = r[i]?.transcript?.trim()
      if (t) candidates.push(t)
    }
    if (!candidates.length) return ""
    const arabicCount = (s: string) => (s.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length
    const latinCount = (s: string) => (s.match(/[A-Za-z]/g) || []).length
    const arabicish = candidates.filter((c) => {
      const a = arabicCount(c)
      const l = latinCount(c)
      return a > 0 && a >= l
    })
    const pool = arabicish.length ? arabicish : candidates
    if (!expectedWords?.length || pool.length === 1) {
      // Honest live dictation: prefer Arabic script (avoids Latin junk/transliteration).
      return pool.slice().sort((a, b) => arabicCount(b) - arabicCount(a) || b.length - a.length)[0]
    }
    // Pick the alternative whose alignment best matches the expected ayah.
    let best = pool[0]
    let bestScore = -1
    for (const c of pool) {
      const s = scoreRecitation(expectedWords, (finalText + " " + c).trim(), "speech")
      const val = s.score * 1000 - s.wrongCount * 2 - s.extraHeardCount * 0.5
      if (val > bestScore) { bestScore = val; best = c }
    }
    return best
  }

  const attach = (r: SpeechRecognitionLike) => {
    configure(r)
    r.onresult = (e: SpeechRecognitionEventLike) => {
      gotAnyResult = true
      let interim = ""
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const res = e.results[k]
        const picked = pickBest(res)
        if (res.isFinal) finalText = (finalText + " " + picked).trim() + " "
        else interim = picked
      }
      onPartial?.((finalText + " " + interim).trim())
    }
    r.onerror = (e: { error?: string }) => {
      const code = e?.error || "unknown"
      if (code === "not-allowed" || code === "service-not-allowed") {
        stopped = true
        fatalError = true
        onError?.("Microphone/speech permission denied. Allow microphone access, then try again.", true)
      } else if (code === "audio-capture") {
        stopped = true
        fatalError = true
        onError?.("No microphone detected. Please check your mic and try again.", true)
      } else if (code === "language-not-supported") {
        // Try next Arabic locale.
        if (langIdx < LANGS.length - 1) {
          langIdx++
          try { r.stop() } catch { /* ignore */ }
          onError?.(`Switching speech language to ${LANGS[langIdx]}…`, false)
        } else {
          fatalError = true
          onError?.("Arabic speech recognition is not supported in this browser. Use Chrome/Edge or guided self-check.", true)
        }
      } else if (code === "network") {
        // Common when browser speech service can't be reached. Keep trying; fallback will handle.
        onError?.("Speech service network issue — keep reciting; checking will continue.", false)
      } else if (code === "no-speech" || code === "aborted") {
        // common between breaths / restarts; ignore
      } else {
        onError?.("Recognition issue: " + code, false)
      }
    }
    r.onend = () => {
      if (!stopped && !fatalError) {
        if (restartTimer) window.clearTimeout(restartTimer)
        restartTimer = window.setTimeout(() => {
          if (stopped || fatalError) return
          try {
            // Recreate recognition instance on restart for Chrome stability.
            rec = new Ctor()
            attach(rec)
            rec.start()
          } catch {
            /* restarting too fast */
          }
        }, 250)
      } else {
        if (restartTimer) window.clearTimeout(restartTimer)
        endedResolve?.(finalText.trim())
      }
    }
  }

  attach(rec)

  return {
    mode: "speech",
    async start() {
      stopped = false
      fatalError = false
      gotAnyResult = false
      finalText = ""
      rec.start()
      await new Promise((res) => setTimeout(res, 150))
    },
    async stop() {
      stopped = true
      if (restartTimer) window.clearTimeout(restartTimer)
      try { rec.stop() } catch { /* already stopped */ }
      return await new Promise<string>((res) => {
        endedResolve = res
        setTimeout(() => {
          if (endedResolve) { endedResolve = null; res(finalText.trim()) }
        }, 1200)
      })
    },
    abort() {
      stopped = true
      fatalError = true
      if (restartTimer) window.clearTimeout(restartTimer)
      endedResolve = null
      try { rec.abort() } catch { /* ignore */ }
    },
  }
}

/* minimal structural types for the vendor-prefixed Web Speech API */
interface SpeechResultLike { isFinal: boolean; length: number; [i: number]: { transcript: string } | undefined }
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
  results: ArrayLike<SpeechResultLike>
}
