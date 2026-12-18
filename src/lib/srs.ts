// Qareen — spaced repetition scheduler (SM-2 derived, configurable & transparent).
// Grades: AGAIN (0), HARD (1), GOOD (2), EASY (3) — mapped to SM-2 qualities 1..5.
export type Grade = "AGAIN" | "HARD" | "GOOD" | "EASY"

export type SrsState = {
  ease: number
  intervalDays: number
  timesReviewed: number
  lapseCount: number
  confidence: number // 1..5 user self-assessment
  needsRevision?: boolean
}

export type SrsParams = {
  // Transparent, user-tunable multipliers (defaults = classic SM-2 behavior)
  easyBonus: number // default 1.3
  hardMultiplier: number // default 0.6
  newIntervalDays: number // first GOOD interval
  againIntervalMinutes: number // relearn delay
  maxIntervalDays: number
}

export const DEFAULT_SRS: SrsParams = {
  easyBonus: 1.3,
  hardMultiplier: 0.6,
  newIntervalDays: 1,
  againIntervalMinutes: 10,
  maxIntervalDays: 180,
}

export type SrsResult = {
  ease: number
  intervalDays: number
  dueDate: Date
  status: "NEW" | "LEARNING" | "DEVELOPING" | "STABLE"
  needsRevision: boolean
  lapseCount: number
}

export function scheduleReview(state: SrsState, grade: Grade, params: SrsParams = DEFAULT_SRS): SrsResult {
  let { ease, intervalDays, timesReviewed, lapseCount } = state
  const quality = { AGAIN: 1, HARD: 3, GOOD: 4, EASY: 5 }[grade]

  // SM-2 ease update
  ease = Math.min(3.2, Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))))

  let needsRevision = state.needsRevision ?? false
  if (grade === "AGAIN") {
    lapseCount += 1
    needsRevision = lapseCount >= 2
    intervalDays = params.againIntervalMinutes / (24 * 60) // minutes as fractional day
    timesReviewed += 1
  } else {
    timesReviewed += 1
    if (intervalDays === 0 || intervalDays < params.newIntervalDays) {
      intervalDays = params.newIntervalDays
      if (grade === "EASY") intervalDays = params.newIntervalDays * params.easyBonus
    } else {
      intervalDays = intervalDays * ease
      if (grade === "HARD") intervalDays = intervalDays * params.hardMultiplier
      if (grade === "EASY") intervalDays = intervalDays * params.easyBonus
    }
  }
  intervalDays = Math.min(params.maxIntervalDays, Math.max(params.againIntervalMinutes / (24 * 60), intervalDays))

  // Status progression from stability signals
  let status: SrsResult["status"]
  if (grade === "AGAIN" || intervalDays <= 1) status = timesReviewed <= 2 ? "LEARNING" : "DEVELOPING"
  else if (intervalDays <= 21) status = "DEVELOPING"
  else status = "STABLE"
  if (needsRevision) status = intervalDays <= 1 ? "LEARNING" : "DEVELOPING"

  const dueDate = new Date(Date.now() + intervalDays * 24 * 3600 * 1000)
  return { ease, intervalDays, dueDate, status, needsRevision, lapseCount }
}

/** Stable-status heuristic used when a user self-declares a passage memorized. */
export function markStable(state: SrsState): SrsResult {
  return {
    ease: Math.max(state.ease, 2.5),
    intervalDays: 30,
    dueDate: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    status: "STABLE",
    needsRevision: false,
    lapseCount: state.lapseCount,
  }
}
