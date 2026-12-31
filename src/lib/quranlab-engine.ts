// Quran Lab TajweedFormer calibrated feedback engine (docs/engine).
//
// This is Qareen's own feedback code built on the documented engine:
//   https://sdk.quranlab.ai/docs/engine
// It reads the whole-take CTC heads from `session.finish()`, the expected units
// from `model.reference.units(surah, ayah)`, and the signed thresholds from
// `model.calibration`. No thresholds are hardcoded here. The engine is checked
// against Quran Lab's published vectors in scripts/check-quranlab-vectors.ts.
//
// It never issues a religious ruling: it reports what the model heard against
// what the ayah prescribes.

export interface CtcHead {
  frames: number
  classes: number
  values: Float32Array | ArrayLike<number>
}

export interface Calibration {
  classes: string[]
  default_context?: string
  /** Site preset metadata (names are also read from thresholds). */
  presets?: Record<string, unknown>
  fusion?: { a?: Record<string, number>; clip?: [number, number] }
  contexts: Record<string, {
    fusion: { heads?: string[]; a?: Record<string, number>; inter1_prep?: string; clip?: [number, number] }
    sites: Record<string, { status?: string; thresholds?: Record<string, number>; floor?: number; presets?: Record<string, { tau: number }> }>
    word?: {
      status?: string
      floor?: number
      presets?: Record<string, { tau: number }>
    } | null
  }>
}

export interface SiteFlag {
  /** Position in the expected units without word bars. */
  i: number
  /** Word index (0-based) of this site. */
  word: number
  siteClass: string
  label: string
  fused: number
  status: string
}

export interface WordReadout {
  word: number
  fused: number
  label: string
  siteClass: string
  flagged: boolean
}

export interface TakeAnalysis {
  flags: SiteFlag[]
  words: WordReadout[]
  /** True when the loaded calibration marks flagged checks as unvalidated. */
  unvalidated: boolean
  /** All site sets, for vector checks (`allPresets: true`). */
  siteFlagsByPreset?: Record<string, SiteFlag[]>
  /** Per-site flagged class lists in calibration order, per set (`allPresets`). */
  siteFlaggedClassesByPreset?: Record<string, Array<{ i: number; word: number; classes: string[]; siteClass: string | null }>>
  /** Per-word readouts for every word set (`allPresets`). */
  wordsByPreset?: Record<string, WordReadout[]>
}

const BLANK = 0
const WORD_BAR = 1
const CONSONANT_MIN = 2
const IKHFA_NASAL = 30
const VOWEL_MIN = 31
const VOWEL_MAX = 36
const CLIP_DEFAULT: [number, number] = [-30, 30]
const NEG_INF = -Infinity
// Token ids: 31=a, 32=i, 33=u, 34=aa, 35=ii, 36=uu.
const SHORT_TO_LONG: Record<number, number> = { 31: 34, 32: 35, 33: 36 }
const LONG_TO_SHORT: Record<number, number> = { 34: 31, 35: 32, 36: 33 }

function logaddexp(a: number, b: number): number {
  if (a === NEG_INF) return b
  if (b === NEG_INF) return a
  if (a === b) return a + Math.LN2
  return a > b ? a + Math.log1p(Math.exp(b - a)) : b + Math.log1p(Math.exp(a - b))
}

/**
 * Full-sequence CTC forward log-likelihood of `seq` on `head` (steps 3 & 10).
 * Both heads are log-probabilities at 40 ms frames over 38 classes.
 */
export function ctcForwardLL(head: CtcHead, seq: number[]): number {
  const T = head.frames
  const C = head.classes
  const v = head.values
  const U = seq.length
  if (!T || !U || C <= 0) return NEG_INF
  const S = 2 * U + 1
  let prev = new Float64Array(S).fill(NEG_INF)
  let cur = new Float64Array(S).fill(NEG_INF)
  prev[0] = v[BLANK]
  if (U > 0) prev[1] = v[seq[0]]
  for (let t = 1; t < T; t++) {
    cur.fill(NEG_INF)
    const off = t * C
    for (let s = 0; s < S; s++) {
      // Blank at even states; label at odd states.
      const label = (s & 1) === 0 ? BLANK : seq[(s - 1) >> 1]
      let acc = logaddexp(prev[s], s > 0 ? prev[s - 1] : NEG_INF)
      if ((s & 1) === 1 && s >= 3 && seq[(s - 1) >> 1] !== seq[(s - 3) >> 1]) {
        acc = logaddexp(acc, prev[s - 2])
      }
      cur[s] = acc + v[off + label]
    }
    const tmp = prev; prev = cur; cur = tmp
  }
  return logaddexp(prev[S - 1], prev[S - 2])
}

/**
 * Exact fast CTC scoring for sequences that differ from the reference only in
 * a local window. Prefix/suffix forward-backward tables are built once per
 * head and reference; each alternative then runs a short forward pass over its
 * changed window only. This is the computation described in docs/engine
 * ("Computing it fast"), and returns exactly the same log-likelihood as
 * `ctcForwardLL` for the same sequence.
 */
export class FastCtcScorer {
  private readonly T: number
  private readonly C: number
  private readonly U: number
  private readonly S: number
  private readonly lp: ArrayLike<number>
  private readonly units: number[]
  private readonly alpha: Float64Array
  private readonly beta: Float64Array
  private readonly ll0: number

  constructor(head: CtcHead, units: number[]) {
    this.T = head.frames
    this.C = head.classes
    this.lp = head.values
    this.units = units
    this.U = units.length
    this.S = 2 * this.U + 1
    if (!this.T || !this.C || !this.U) {
      this.alpha = new Float64Array(0)
      this.beta = new Float64Array(0)
      this.ll0 = NEG_INF
      return
    }
    const { T, C, U, S, lp, units: u } = this
    const alpha = new Float64Array(T * S).fill(NEG_INF)
    // Forward table for the reference path.
    alpha[0] = lp[BLANK]
    alpha[1] = lp[u[0]]
    for (let t = 1; t < T; t++) {
      const prev = (t - 1) * S
      const cur = t * S
      const off = t * C
      for (let s = 0; s < S; s++) {
        let acc = alpha[prev + s]
        if (s > 0) acc = logaddexp(acc, alpha[prev + s - 1])
        if (s >= 3 && (s & 1) === 1) {
          const a = u[(s - 1) >> 1]
          const b = u[(s - 3) >> 1]
          if (a !== b) acc = logaddexp(acc, alpha[prev + s - 2])
        }
        if (acc !== NEG_INF) {
          const label = (s & 1) === 0 ? BLANK : u[(s - 1) >> 1]
          alpha[cur + s] = acc + lp[off + label]
        }
      }
    }
    const last = (T - 1) * S
    this.ll0 = logaddexp(alpha[last + S - 1], alpha[last + S - 2])

    // Backward table (excluding the current frame's emission) for the suffix.
    const beta = new Float64Array(T * S).fill(NEG_INF)
    beta[last + S - 1] = 0
    beta[last + S - 2] = 0
    for (let t = T - 2; t >= 0; t--) {
      const next = (t + 1) * S
      const cur = t * S
      const off = (t + 1) * C
      for (let s = 0; s < S; s++) {
        const label = (s & 1) === 0 ? BLANK : u[(s - 1) >> 1]
        let acc = NEG_INF
        if (beta[next + s] !== NEG_INF) acc = logaddexp(acc, lp[off + label] + beta[next + s])
        if (s + 1 < S && beta[next + s + 1] !== NEG_INF) {
          const l1 = ((s + 1) & 1) === 0 ? BLANK : u[((s + 1) - 1) >> 1]
          acc = logaddexp(acc, lp[off + l1] + beta[next + s + 1])
        }
        if (s + 2 < S && (s & 1) === 1 && beta[next + s + 2] !== NEG_INF) {
          const l2 = u[((s + 2) - 1) >> 1]
          if (label !== l2) acc = logaddexp(acc, lp[off + l2] + beta[next + s + 2])
        }
        beta[cur + s] = acc
      }
    }
    this.alpha = alpha
    this.beta = beta
  }

  /**
   * Full-sequence CTC forward LL for a sequence that shares a prefix and/or
   * suffix with the reference. The shared prefix reuses the reference alpha
   * table; the changed middle window gets a short local forward pass; the
   * shared suffix is joined once at its first entered label using the
   * reference beta table. Exactly equal to `ctcForwardLL`.
   */
  score(seq: number[]): number {
    const { T, C, U, S, lp, units } = this
    if (!T || !C) return NEG_INF
    if (!seq.length) {
      let sum = 0
      for (let t = 0; t < T; t++) {
        const v = lp[t * C + BLANK]
        if (!Number.isFinite(v)) return NEG_INF
        sum += v
      }
      return sum
    }
    if (!U) return NEG_INF
    let same = seq.length === U
    if (same) {
      for (let i = 0; i < U; i++) if (seq[i] !== units[i]) { same = false; break }
    }
    if (same) return this.ll0
    if (T < seq.length) return NEG_INF

    // Unchanged prefix length a, unchanged suffix length d, changed window
    // seq[a .. a+Lc) replacing units[a .. b) where b = U - d.
    let a = 0
    while (a < U && a < seq.length && seq[a] === units[a]) a++
    let b = U
    let c = seq.length
    while (b > a && c > a && seq[c - 1] === units[b - 1]) { b--; c-- }
    const Lc = c - a
    const qIdx = 2 * Lc // local state index of the blank before the suffix / end
    const suffixFirst = b < U ? units[b] : -1
    const suffixOff = b < U ? 2 * b + 1 : -1

    let total = NEG_INF
    // t = 0 initialization of the local window states (0 = blank after prefix).
    let prev = new Float64Array(qIdx + 1).fill(NEG_INF)
    let cur = new Float64Array(qIdx + 1).fill(NEG_INF)
    prev[0] = this.alpha[2 * a]
    if (Lc > 0 && a === 0) prev[1] = lp[seq[0]]

    // Suffix entry at t = 0 when the alternative is pure suffix (a = 0, Lc = 0).
    if (b < U && a === 0 && Lc === 0) {
      const e = lp[suffixFirst] + this.beta[suffixOff]
      if (Number.isFinite(e)) total = logaddexp(total, e)
    }

    for (let t = 1; t < T; t++) {
      const off = t * C
      cur[0] = this.alpha[t * S + 2 * a]
      for (let j = 1; j <= qIdx; j++) {
        const label = (j & 1) === 1 ? seq[a + ((j - 1) >> 1)] : BLANK
        let acc = logaddexp(prev[j], prev[j - 1])
        if ((j & 1) === 1 && j >= 3) {
          const prevLabel = seq[a + ((j - 3) >> 1)]
          if (label !== prevLabel) acc = logaddexp(acc, prev[j - 2])
        }
        if (j === 1 && a > 0) {
          const prevLabel = units[a - 1]
          if (label !== prevLabel) acc = logaddexp(acc, this.alpha[(t - 1) * S + 2 * a - 1])
        }
        if (acc !== NEG_INF) acc += lp[off + label]
        cur[j] = acc
      }

      // Join the suffix at its first entered label (state 2b+1) at time t.
      if (b < U) {
        let pred = prev[qIdx] // blank before suffix at t-1
        if (Lc > 0) {
          if (seq[a + Lc - 1] !== suffixFirst) pred = logaddexp(pred, prev[qIdx - 1])
        } else if (a > 0) {
          if (units[a - 1] !== suffixFirst) pred = logaddexp(pred, this.alpha[(t - 1) * S + 2 * a - 1])
        }
        if (pred !== NEG_INF) {
          const e = pred + lp[off + suffixFirst] + this.beta[t * S + suffixOff]
          if (Number.isFinite(e)) total = logaddexp(total, e)
        }
      }

      const tmp = prev; prev = cur; cur = tmp
      if (Lc === 0) break // local state is just the reference blank; no need to keep looping
    }

    if (b === U) {
      const lastT = (T - 1) * S
      if (Lc > 0) {
        total = logaddexp(total, prev[qIdx - 1])
        total = logaddexp(total, prev[qIdx])
      } else if (a > 0) {
        total = logaddexp(total, this.alpha[lastT + 2 * a - 1])
        total = logaddexp(total, this.alpha[lastT + 2 * a])
      } else {
        total = logaddexp(total, this.alpha[lastT])
      }
    } else if (Lc === 0 && T > 1) {
      // Loop broke after t = 1 because there are no local states to evolve;
      // suffix joins for later frames use reference alpha directly.
      for (let t = 2; t < T; t++) {
        const off = t * C
        let pred = this.alpha[(t - 1) * S + 2 * a]
        if (a > 0 && units[a - 1] !== suffixFirst) {
          pred = logaddexp(pred, this.alpha[(t - 1) * S + 2 * a - 1])
        }
        if (pred !== NEG_INF) {
          const e = pred + lp[off + suffixFirst] + this.beta[t * S + suffixOff]
          if (Number.isFinite(e)) total = logaddexp(total, e)
        }
      }
    }
    return total
  }
}

/** Step 2: fold the word bar into blank by logaddexp, then -inf on the bar. */
export function prepInter1(head: CtcHead): CtcHead {
  const out = new Float64Array(head.frames * head.classes)
  for (let i = 0; i < out.length; i++) out[i] = head.values[i]
  for (let t = 0; t < head.frames; t++) {
    const off = t * head.classes
    const merged = logaddexp(out[off + BLANK], out[off + WORD_BAR])
    out[off + BLANK] = merged
    out[off + WORD_BAR] = NEG_INF
  }
  return { frames: head.frames, classes: head.classes, values: out }
}

type Alternative = { seq: number[]; cls: string; kind?: "sub" | "del" | "ins"; pos?: number; token?: number }

function isConsonant(id: number): boolean { return id >= CONSONANT_MIN && id <= IKHFA_NASAL }
function isVowel(id: number): boolean { return id >= VOWEL_MIN && id <= VOWEL_MAX }

function classify(from: number, to: number, kind: "sub" | "del" | "ins"): string {
  if (kind === "ins") return "vowel_ins"
  if (kind === "del") return isVowel(from) ? "vowel_del" : "cons_del"
  if (isVowel(from) && isVowel(to)) {
    if (SHORT_TO_LONG[from] === to) return "short_to_long"
    if (LONG_TO_SHORT[from] === to) return "long_to_short"
    return "vowel_sub"
  }
  return "cons_sub"
}

/** Steps 5 & 6: alternatives for one window position (or a whole word). */
function windowAlternatives(units: number[], pos: number, isWord = false): Alternative[] {
  const out: Alternative[] = []
  const old = units[pos]
  const group = isVowel(old) ? [VOWEL_MIN, VOWEL_MAX] : [CONSONANT_MIN, IKHFA_NASAL]
  for (let id = group[0]; id <= group[1]; id++) {
    if (id === old) continue
    const seq = units.slice()
    seq[pos] = id
    out.push({ seq, cls: classify(old, id, "sub"), kind: "sub", pos, token: id })
  }
  // Step 14 leaves out a deletion that would empty the word; step 5 allows it.
  if (!isWord || units.length > 1) {
    const del = units.slice()
    del.splice(pos, 1)
    out.push({ seq: del, cls: classify(old, -1, "del"), kind: "del", pos })
  }
  const nextIsVowel = pos + 1 < units.length && isVowel(units[pos + 1])
  if (!isVowel(old) && !nextIsVowel) {
    for (let id = VOWEL_MIN; id <= VOWEL_MAX; id++) {
      const ins = units.slice()
      ins.splice(pos + 1, 0, id)
      out.push({ seq: ins, cls: "vowel_ins", kind: "ins", pos, token: id })
    }
  }
  return out
}

function siteAlternatives(units: number[], i: number): Alternative[] {
  const out: Alternative[] = []
  const windowEnd = isVowel(units[i + 1] ?? -1) ? i + 1 : i
  for (let pos = i; pos <= windowEnd; pos++) {
    out.push(...windowAlternatives(units, pos))
  }
  return out
}

function wordAlternatives(units: number[]): Alternative[] {
  const out: Alternative[] = []
  for (let pos = 0; pos < units.length; pos++) {
    out.push(...windowAlternatives(units, pos, true))
  }
  return out
}

function statusShown(status: string | undefined, optIn: string[], cls?: string): boolean {
  if (status === "off") return false
  if (status === "validated") return true
  return optIn.includes(status || "") || (!!cls && optIn.includes(cls))
}

function siteLabel(seq: number[], pos: number, from: number, to: number, names: string[], kind: "sub" | "del" | "ins"): string {
  if (kind === "del") return `del${pos}`
  if (kind === "ins") return `ins${pos}:${names[to] ?? String(to)}`
  return `sub${pos}:${names[to] ?? String(to)}`
}

/**
 * Per-site class evidence (steps 3–8), exposed so tests can compare every LLR
 * against Quran Lab's published vectors, not just the final flags.
 */
export function siteEvidences(opts: {
  heads: Record<string, CtcHead>
  calibration: Calibration
  context: string
  units: number[]
  names?: string[]
}): Array<{ i: number; word: number; classes: Record<string, { llr_log_probs: number; llr_inter1: number; fused: number; label: string }> }> {
  const { heads, calibration, context, names = [] } = opts
  const ctx = calibration.contexts[context]
  const aHead = heads["log_probs"]
  const bOrig = heads["inter1_log_probs"]
  if (!ctx || !aHead || !bOrig) return []
  const bHead = prepInter1(bOrig)
  const clip = ctx.fusion?.clip ?? calibration.fusion?.clip ?? CLIP_DEFAULT
  const fusionA = ctx.fusion?.a ?? calibration.fusion?.a ?? {}
  const weight = (cls: string) => fusionA[cls] ?? fusionA.default ?? 0.5

  const path: number[] = []
  const pathWord: number[] = []
  let word = 0
  for (const id of opts.units) {
    if (id === WORD_BAR) { word++; continue }
    path.push(id)
    pathWord.push(word)
  }
  const llA0 = ctcForwardLL(aHead, path)
  const llB0 = ctcForwardLL(bHead, path)
  const fastA = path.length ? new FastCtcScorer(aHead, path) : null
  const fastB = path.length ? new FastCtcScorer(bHead, path) : null

  return path.map((_, i) => {
    const classes: Record<string, { llr_log_probs: number; llr_inter1: number; fused: number; label: string }> = {}
    if (!isConsonant(path[i])) return { i, word: pathWord[i], classes }
    const window = path.slice(i, (isVowel(path[i + 1] ?? -1) ? i + 1 : i) + 1)
    for (const alt of siteAlternatives(path, i)) {
      const rawA = (fastA ? fastA.score(alt.seq) : NEG_INF) - llA0
      const rawB = (fastB ? fastB.score(alt.seq) : NEG_INF) - llB0
      // The published per-head LLRs are clipped to [-30, 30] for comparison
      // only (docs/engine); fusion uses the raw values, then clips fused.
      const llr_log_probs = Math.min(30, Math.max(-30, rawA))
      const llr_inter1 = Math.min(30, Math.max(-30, rawB))
      const a = weight(alt.cls)
      let fused = a * rawA + (1 - a) * rawB
      if (!Number.isFinite(fused)) fused = -30
      fused = Math.min(clip[1], Math.max(clip[0], fused))
      const prev = classes[alt.cls]
      if (!prev || fused > prev.fused) {
        const altWindow = alt.seq.slice(i, i + alt.seq.length - path.length + window.length)
        let label = ""
        if (altWindow.length === window.length) {
          const pos = altWindow.findIndex((x, k) => x !== window[k])
          if (pos >= 0) label = siteLabel(altWindow, pos, window[pos], altWindow[pos], names, "sub")
        } else if (altWindow.length === window.length - 1) {
          let pos = 0
          while (pos < altWindow.length && altWindow[pos] === window[pos]) pos++
          label = siteLabel(window, pos, window[pos], -1, names, "del")
        } else if (altWindow.length === window.length + 1) {
          let pos = 0
          while (pos < window.length && altWindow[pos] === window[pos]) pos++
          label = siteLabel(window, Math.max(0, pos - 1), -1, altWindow[pos], names, "ins")
        }
        classes[alt.cls] = { llr_log_probs, llr_inter1, fused, label }
      }
    }
    return { i, word: pathWord[i], classes }
  })
}

/** Label for a word readout edit: position in the changed window, token by name. */
function wordEditLabel(alt: Alternative, names: string[]): string {
  const tokenName = alt.token !== undefined ? (names[alt.token] ?? String(alt.token)) : ""
  if (alt.kind === "del") return `del${alt.pos ?? 0}`
  if (alt.kind === "ins") return `ins${alt.pos ?? 0}:${tokenName}`
  return `sub${alt.pos ?? 0}:${tokenName}`
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values))
}

/**
 * Steps 1–9 and 14 of the documented engine, for one whole take.
 * `units` is `model.reference.units(surah, ayah).units` (word bars included).
 *
 * `preset` selects the site set and `wordPreset` the per-word readout set
 * (their names differ: sites strict/balanced/sensitive/very_sensitive, words
 * strict/general/beginner). `allPresets` exposes every set for vector checks.
 */
export function analyzeTake(opts: {
  heads: Record<string, CtcHead>
  calibration: Calibration
  context: string
  units: number[]
  wordCount: number
  preset?: string
  wordPreset?: string
  optIn?: string[]
  names?: string[]
  allPresets?: boolean
}): TakeAnalysis {
  const {
    heads, calibration, context,
    preset = "strict", wordPreset = "strict",
    optIn = ["experimental", "unverified"], names = [], allPresets = false,
  } = opts
  const ctx = calibration.contexts[context]
  const aHead = heads["log_probs"]
  const bOrig = heads["inter1_log_probs"]
  if (!ctx || !aHead || !bOrig) {
    return {
      flags: [], words: [], unvalidated: false,
      ...(allPresets ? { siteFlagsByPreset: {}, siteFlaggedClassesByPreset: {}, wordsByPreset: {} } : {}),
    }
  }

  const bHead = prepInter1(bOrig)
  const clip = ctx.fusion?.clip ?? calibration.fusion?.clip ?? CLIP_DEFAULT
  const fusionA = ctx.fusion?.a ?? calibration.fusion?.a ?? {}
  const weight = (cls: string) => fusionA[cls] ?? fusionA.default ?? 0.5

  // Step 1: path without word bars, with the word of each unit.
  const path: number[] = []
  const pathWord: number[] = []
  let word = 0
  for (const id of opts.units) {
    if (id === WORD_BAR) { word++; continue }
    path.push(id)
    pathWord.push(word)
  }
  const llA0 = ctcForwardLL(aHead, path)
  const llB0 = ctcForwardLL(bHead, path)
  // Prefix/suffix reuse: reference alpha/beta tables are built once per head,
  // and each single-edit alternative scores only its changed window. Exact
  // same log-likelihoods as ctcForwardLL (verified by the vector suite).
  const fastA = path.length ? new FastCtcScorer(aHead, path) : null
  const fastB = path.length ? new FastCtcScorer(bHead, path) : null
  const evidence = (seq: number[], cls: string) => {
    const rawA = (fastA ? fastA.score(seq) : NEG_INF) - llA0
    const rawB = (fastB ? fastB.score(seq) : NEG_INF) - llB0
    const a = weight(cls)
    let fused = a * rawA + (1 - a) * rawB
    if (!Number.isFinite(fused)) fused = -30
    return Math.min(clip[1], Math.max(clip[0], fused))
  }

  const sitePresetNames = allPresets
    ? uniqueStrings([
        preset,
        ...Object.values(ctx.sites).flatMap((info) => Object.keys(info.thresholds ?? {})),
      ])
    : [preset]
  const flagsByPreset: Record<string, SiteFlag[]> = {}
  const siteClassesByPreset: Record<string, Array<{ i: number; word: number; classes: string[]; siteClass: string | null }>> = {}
  for (const p of sitePresetNames) { flagsByPreset[p] = []; siteClassesByPreset[p] = [] }

  // Steps 4–9: site flags, evidence computed once and gated per set.
  for (let i = 0; i < path.length; i++) {
    if (!isConsonant(path[i])) continue
    const alts = siteAlternatives(path, i)
    const bestByClass = new Map<string, { fused: number; label: string }>()
    for (const alt of alts) {
      const fused = evidence(alt.seq, alt.cls)
      const prev = bestByClass.get(alt.cls)
      if (!prev || fused > prev.fused) {
        const label = wordEditLabel(alt, names)
        bestByClass.set(alt.cls, { fused, label })
      }
    }
    const classOrder = calibration.classes
    const classes = classOrder.flatMap((cls) => {
      const best = bestByClass.get(cls)
      const info = ctx.sites[cls]
      if (!best || !info) return []
      return [{ cls, fused: best.fused, label: best.label, status: info.status || "off" }]
    })
    for (const p of sitePresetNames) {
      const flaggedClasses: string[] = []
      let winner: { cls: string; fused: number; label: string; status: string } | null = null
      for (const entry of classes) {
        if (!statusShown(entry.status, optIn, entry.cls)) continue
        const threshold = ctx.sites[entry.cls]?.thresholds?.[p]
        if (threshold === undefined) continue
        if (entry.fused > threshold) {
          flaggedClasses.push(entry.cls)
          if (!winner || entry.fused > winner.fused) winner = entry
        }
      }
      if (allPresets) {
        siteClassesByPreset[p].push({
          i, word: pathWord[i], classes: flaggedClasses, siteClass: winner?.cls ?? null,
        })
      }
      if (winner) {
        flagsByPreset[p].push({
          i, word: pathWord[i], siteClass: winner.cls, label: winner.label, fused: winner.fused, status: winner.status,
        })
      }
    }
  }

  const flags = flagsByPreset[preset] ?? []
  let unvalidated = flags.some((f) => f.status !== "validated")

  // Step 14: per-word readout, when the context has a `word` block.
  const wordBlock = ctx.word
  const wordBest: Array<{ word: number; fused: number; label: string; siteClass: string }> = []
  if (wordBlock?.presets) {
    const ranges: Array<{ start: number; end: number }> = Array.from(
      { length: Math.max(0, opts.wordCount) },
      () => ({ start: -1, end: -1 }),
    )
    for (let k = 0; k < path.length; k++) {
      const w = pathWord[k]
      if (w < 0 || w >= ranges.length) continue
      if (ranges[w].start < 0) ranges[w].start = k
      ranges[w].end = k + 1
    }
    for (let wi = 0; wi < opts.wordCount; wi++) {
      const { start, end } = ranges[wi]
      if (start < 0) {
        wordBest.push({ word: wi, fused: Number.NEGATIVE_INFINITY, label: "", siteClass: "" })
        continue
      }
      const unitWindow = path.slice(start, end)
      let best: { fused: number; label: string; cls: string } | null = null
      for (const alt of wordAlternatives(unitWindow)) {
        // Step 14: the alternative is the whole ayah path with this word's
        // window replaced by the changed word window.
        const seq = [...path.slice(0, start), ...alt.seq, ...path.slice(end)]
        const fused = evidence(seq, alt.cls)
        if (!best || fused > best.fused) {
          best = { fused, label: wordEditLabel(alt, names), cls: alt.cls }
        }
      }
      wordBest.push({
        word: wi,
        fused: best?.fused ?? Number.NEGATIVE_INFINITY,
        label: best?.label ?? "",
        siteClass: best?.cls ?? "",
      })
    }
  }
  const wordPresetNames = allPresets && wordBlock?.presets
    ? uniqueStrings([wordPreset, ...Object.keys(wordBlock.presets)])
    : [wordPreset]
  const wordsByPreset: Record<string, WordReadout[]> = {}
  const wordShown = !!wordBlock && statusShown(wordBlock.status, optIn)
  for (const p of wordPresetNames) {
    if (!wordBlock?.presets) { wordsByPreset[p] = []; continue }
    const tau = Math.max(wordBlock.presets[p]?.tau ?? Number.POSITIVE_INFINITY, wordBlock.floor ?? 0)
    wordsByPreset[p] = wordBest.map((b) => ({
      word: b.word,
      fused: b.fused,
      label: b.label,
      siteClass: b.siteClass,
      flagged: wordShown && Number.isFinite(b.fused) && b.fused >= tau,
    }))
  }
  const words = wordsByPreset[wordPreset] ?? []
  if (wordBlock && wordBlock.status !== "validated" && words.some((w) => w.flagged)) unvalidated = true

  return {
    flags,
    words,
    unvalidated,
    ...(allPresets
      ? { siteFlagsByPreset: flagsByPreset, siteFlaggedClassesByPreset: siteClassesByPreset, wordsByPreset }
      : {}),
  }
}
