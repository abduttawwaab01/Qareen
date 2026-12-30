// Qareen — pure reminder scheduling math, shared by the server push dispatch
// and the in-app scheduler so both agree, to the minute, on when a reminder
// is due.
//
// Rules (mirrors the Reminders page):
//  - times are wall-clock times in the reminder's IANA time zone;
//  - a reminder is due on an enabled day-of-week, within GRACE_MIN minutes
//    after its set time (so a 5-minute external ping never misses the
//    window; the window may roll past midnight);
//  - a time set inside quiet hours never fires during quiet hours: it defers
//    to the next quiet end (the UI warns when this happens);
//  - one delivery per reminder occurrence (lastSentAt), tracked by the local
//    day the reminder was set for, not by the fire date — so a 23:50 reminder
//    delivered at 00:10 does not suppress the next evening's reminder.

export const GRACE_MIN = 30

export const REMINDER_KINDS = ["reading", "memorization", "revision", "tajweed", "session-incomplete"] as const
export type ReminderKind = (typeof REMINDER_KINDS)[number]

export type ReminderSchedule = {
  timeOfDay: string // "HH:MM"
  days: number[] // 0 (Sun) .. 6 (Sat)
  quietStart: string // "HH:MM"
  quietEnd: string // "HH:MM"
  timezone: string // IANA
}

/** "HH:MM" → minutes since midnight, or the fallback when malformed. */
export function parseHHMM(value: unknown, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? "").trim())
  if (!m) return fallback
  const h = Number(m[1])
  const min = Number(m[2])
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return fallback
  return h * 60 + min
}

/** The stored `days` field is a JSON string. Malformed → every day; an
 *  explicit empty array means no days (the reminder cannot be due). */
export function parseDays(raw: unknown): number[] {
  const EVERY = [1, 2, 3, 4, 5, 6, 0]
  let list: unknown = raw
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw)
    } catch {
      return EVERY
    }
  }
  if (!Array.isArray(list)) return EVERY
  return Array.from(
    new Set(list.filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6).map((d) => Number(d))),
  )
}

/** An IANA zone the runtime accepts, or "UTC". */
export function safeTimezone(tz?: string | null): string {
  if (!tz) return "UTC"
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz })
    return tz
  } catch {
    return "UTC"
  }
}

export type LocalWhen = { weekday: number; minutes: number; dateKey: string }

/** Local wall-clock parts of `now` in `tz`: weekday (0 Sun..6 Sat), minutes
 *  since midnight, and a YYYY-MM-DD key for per-day dedupe. */
export function localWhen(now: Date, timezone: string): LocalWhen {
  const zone = safeTimezone(timezone)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    hour12: false,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  const weekday = ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[get("weekday")] ?? 0
  const hour = Number(get("hour")) % 24 // some ICU builds render midnight as "24"
  const minutes = hour * 60 + Number(get("minute"))
  const dateKey = `${get("year")}-${get("month")}-${get("day")}`
  return { weekday, minutes, dateKey }
}

/** Add `days` to a YYYY-MM-DD key (calendar arithmetic in UTC, no DST issues). */
function shiftDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days))
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0")
  const dd = String(dt.getUTCDate()).padStart(2, "0")
  return `${dt.getUTCFullYear()}-${mm}-${dd}`
}

/** Is `minute` inside the quiet window? Handles windows that wrap midnight. */
export function inQuietWindow(minute: number, quietStart: number, quietEnd: number): boolean {
  if (quietStart === quietEnd) return false
  if (quietStart < quietEnd) return minute >= quietStart && minute < quietEnd
  return minute >= quietStart || minute < quietEnd // wraps midnight (e.g. 22:00–06:00)
}

type FireTiming = {
  /** Minutes after midnight at which the reminder fires (in local time). */
  fireMinute: number
  /** 0 = fires the same local day it was set for; 1 = next morning. */
  dayShift: number
  /** True when the reminder's set time falls inside quiet hours. */
  deferred: boolean
}

/** When a reminder set at `timeOfDay` actually fires, relative to the day it
 *  was set for. A time inside quiet hours defers to the quiet end:
 *   - same-day quiet window (13:00–15:00) → quietEnd that same day;
 *   - early morning inside a wrapping window (04:00 with 22:00–06:00) → the
 *     quiet end later the same day;
 *   - late evening inside a wrapping window (23:00 with 22:00–06:00) → the
 *     quiet end the FOLLOWING morning. */
export function fireTiming(spec: Pick<ReminderSchedule, "timeOfDay" | "quietStart" | "quietEnd">): FireTiming {
  const time = parseHHMM(spec.timeOfDay, 8 * 60)
  const quietStart = parseHHMM(spec.quietStart, 22 * 60)
  const quietEnd = parseHHMM(spec.quietEnd, 6 * 60)
  const deferred = inQuietWindow(time, quietStart, quietEnd)
  if (!deferred) return { fireMinute: time, dayShift: 0, deferred: false }
  if (quietStart < quietEnd) return { fireMinute: quietEnd, dayShift: 0, deferred: true } // same-day quiet window
  if (time < quietEnd) return { fireMinute: quietEnd, dayShift: 0, deferred: true } // early morning
  return { fireMinute: quietEnd, dayShift: 1, deferred: true } // late evening → next morning
}

export type DueInfo = {
  due: boolean
  deferred: boolean
  /** Local YYYY-MM-DD of the day the reminder was set for (present when due). */
  occurrenceKey?: string
}

/** Whether `spec` is due at `now`, and which local day's occurrence is due. */
export function reminderDue(spec: ReminderSchedule, now: Date): DueInfo {
  const zone = safeTimezone(spec.timezone)
  const when = localWhen(now, zone)
  const days = parseDays(spec.days)
  const { fireMinute, dayShift, deferred } = fireTiming(spec)
  // Check today's occurrence and yesterday's occurrence (a reminder set for
  // late yesterday can fire/grace-roll past midnight into today).
  for (const refOffset of [0, -1]) {
    const refWeekday = (when.weekday + refOffset + 7) % 7
    if (!days.includes(refWeekday)) continue
    const fireRelToday = fireMinute + 1440 * dayShift + (refOffset === -1 ? -1440 : 0)
    const diff = when.minutes - fireRelToday
    if (diff >= 0 && diff < GRACE_MIN) {
      return { due: true, deferred, occurrenceKey: shiftDateKey(when.dateKey, refOffset) }
    }
  }
  return { due: false, deferred }
}

/** The local day key an already-sent reminder belongs to. */
export function sentOccurrenceKey(
  lastSentAt: Date | string | null | undefined,
  spec: Pick<ReminderSchedule, "timeOfDay" | "quietStart" | "quietEnd" | "timezone">,
): string | null {
  if (!lastSentAt) return null
  const sent = typeof lastSentAt === "string" ? new Date(lastSentAt) : lastSentAt
  if (!Number.isFinite(sent.getTime())) return null
  const when = localWhen(sent, safeTimezone(spec.timezone))
  const { fireMinute, dayShift } = fireTiming(spec)
  // A reminder that crossed midnight (late-evening grace roll, or quiet-hour
  // deferral to next morning) belongs to the previous local day.
  let back = dayShift
  if (dayShift === 0 && when.minutes < fireMinute) back += 1
  return shiftDateKey(when.dateKey, -back)
}

/** True when the due occurrence at `now` was already delivered. */
export function alreadySentForDue(
  lastSentAt: Date | string | null | undefined,
  spec: ReminderSchedule,
  now: Date,
): boolean {
  const info = reminderDue(spec, now)
  if (!info.due || !info.occurrenceKey) return false
  return sentOccurrenceKey(lastSentAt, spec) === info.occurrenceKey
}

/** Gentle, no-guilt copy per reminder kind, with a deep link into the app. */
export const REMINDER_COPY: Record<string, { title: string; body: string; url: string }> = {
  reading: { title: "Qareen — time to read", body: "Pick up your Qur'an reading where you left off, in sha Allah.", url: "/#/quran" },
  memorization: { title: "Qareen — Hifz practice", body: "A calm moment for your new ayah — one word at a time.", url: "/#/hifz" },
  revision: { title: "Qareen — revision ready", body: "A memorized ayah is due for review — gently, at your pace.", url: "/#/hifz/review" },
  tajweed: { title: "Qareen — Tajweed lesson", body: "A short tajweed lesson is ready whenever you are.", url: "/#/tajweed" },
  "session-incomplete": { title: "Qareen — your session is saved", body: "Your unfinished session is waiting — continue whenever you like. No rush, no guilt.", url: "/#/hifz/session" },
}

export function copyFor(kind: string): { title: string; body: string; url: string } {
  return REMINDER_COPY[kind] ?? { title: "Qareen", body: "A gentle nudge to keep going, in sha Allah.", url: "/#/dashboard" }
}
