// Verifies the reminder scheduling math shared by the server push dispatcher
// and the in-app scheduler: time zones, day-of-week, quiet-hour deferral,
// 30-minute grace window, and per-occurrence dedupe.
import assert from "node:assert/strict"
import {
  GRACE_MIN,
  alreadySentForDue,
  fireTiming,
  inQuietWindow,
  parseDays,
  reminderDue,
  safeTimezone,
  sentOccurrenceKey,
} from "../src/lib/reminder-schedule"

let passed = 0
function check(name: string, fn: () => void) {
  fn()
  passed += 1
  console.log("  ok", name)
}

const base = { timeOfDay: "08:00", days: [1, 2, 3, 4, 5, 6, 0], quietStart: "22:00", quietEnd: "06:00", timezone: "UTC" }

check("grace window: due from set time up to GRACE_MIN-1", () => {
  assert.equal(GRACE_MIN, 30)
  assert.deepEqual(reminderDue(base, new Date("2026-12-30T08:00:00Z")), { due: true, deferred: false, occurrenceKey: "2026-12-30" })
  assert.equal(reminderDue(base, new Date("2026-12-30T08:29:59Z")).due, true)
  assert.equal(reminderDue(base, new Date("2026-12-30T07:59:59Z")).due, false)
  assert.equal(reminderDue(base, new Date("2026-12-30T08:30:00Z")).due, false)
  assert.equal(reminderDue(base, new Date("2026-12-30T09:00:00Z")).due, false)
})

check("time zone: 08:00 local in New York is 13:00 UTC in December", () => {
  const spec = { ...base, timezone: "America/New_York" }
  assert.equal(reminderDue(spec, new Date("2026-12-30T13:00:00Z")).due, true)
  assert.equal(reminderDue(spec, new Date("2026-12-30T08:00:00Z")).due, false)
  assert.equal(reminderDue(spec, new Date("2026-12-30T13:10:00Z")).occurrenceKey, "2026-12-30")
})

check("day-of-week filter uses the local weekday", () => {
  // 2026-12-30 is a Wednesday (3).
  const wed = { ...base, days: [3] }
  const tue = { ...base, days: [2] }
  assert.equal(reminderDue(wed, new Date("2026-12-30T08:00:00Z")).due, true)
  assert.equal(reminderDue(tue, new Date("2026-12-30T08:00:00Z")).due, false)
  // 2026-12-30 01:00 UTC is still Tuesday 20:00 in New York.
  assert.equal(reminderDue({ ...tue, timezone: "America/New_York", timeOfDay: "20:00" }, new Date("2026-12-30T01:00:00Z")).due, true)
})

check("empty days means never due; malformed days means every day", () => {
  assert.deepEqual(parseDays("[]"), [])
  assert.equal(reminderDue({ ...base, days: [] }, new Date("2026-12-30T08:00:00Z")).due, false)
  assert.deepEqual(parseDays("not json"), [1, 2, 3, 4, 5, 6, 0])
  assert.deepEqual(parseDays("[1,1,3,9]"), [1, 3])
})

check("quiet hours: deferral to quiet end, same day and wrapping midnight", () => {
  // Same-day quiet window 13:00–15:00, time 14:00 → 15:00 same day.
  assert.deepEqual(fireTiming({ timeOfDay: "14:00", quietStart: "13:00", quietEnd: "15:00" }), {
    fireMinute: 900,
    dayShift: 0,
    deferred: true,
  })
  // Early morning inside 22:00–06:00, time 04:00 → 06:00 same day.
  assert.deepEqual(fireTiming({ timeOfDay: "04:00", quietStart: "22:00", quietEnd: "06:00" }), {
    fireMinute: 360,
    dayShift: 0,
    deferred: true,
  })
  // Late evening inside 22:00–06:00, time 23:00 → 06:00 next day.
  assert.deepEqual(fireTiming({ timeOfDay: "23:00", quietStart: "22:00", quietEnd: "06:00" }), {
    fireMinute: 360,
    dayShift: 1,
    deferred: true,
  })
  assert.equal(inQuietWindow(23 * 60, 22 * 60, 6 * 60), true)
  assert.equal(inQuietWindow(5 * 60, 22 * 60, 6 * 60), true)
  assert.equal(inQuietWindow(12 * 60, 22 * 60, 6 * 60), false)
  assert.equal(inQuietWindow(12 * 60, 12 * 60, 12 * 60), false)
})

check("quiet-deferred reminder fires at quiet end and keeps the original occurrence day", () => {
  // Wednesday 23:00 → Thursday 06:00, occurrence day Wednesday.
  const spec = { timeOfDay: "23:00", days: [3], quietStart: "22:00", quietEnd: "06:00", timezone: "UTC" }
  assert.equal(reminderDue(spec, new Date("2026-12-30T23:10:00Z")).due, false)
  const thursday = reminderDue(spec, new Date("2026-12-31T06:05:00Z"))
  assert.equal(thursday.due, true)
  assert.equal(thursday.occurrenceKey, "2026-12-30")
  // Thursday 23:00 is not a selected day, so nothing fires Thursday night.
  assert.equal(reminderDue(spec, new Date("2026-12-31T23:05:00Z")).due, false)
})

check("grace window can roll past midnight with the previous day's occurrence key", () => {
  const spec = { ...base, timeOfDay: "23:50", quietStart: "01:00", quietEnd: "04:00" }
  const after = reminderDue(spec, new Date("2026-12-31T00:10:00Z"))
  assert.equal(after.due, true)
  assert.equal(after.occurrenceKey, "2026-12-30")
  // Day filter is the day the reminder was set for (Wednesday), not Thursday.
  assert.equal(reminderDue({ ...spec, days: [3] }, new Date("2026-12-31T00:10:00Z")).due, true)
  assert.equal(reminderDue({ ...spec, days: [4] }, new Date("2026-12-31T00:10:00Z")).due, false)
})

check("dedupe is per local occurrence, not per calendar day of delivery", () => {
  const spec = { ...base, timeOfDay: "23:50", quietStart: "01:00", quietEnd: "04:00" }
  const sentAt = new Date("2026-12-31T00:10:00Z") // delivered for Dec 30's occurrence
  const now = new Date("2026-12-31T23:55:00Z") // Dec 31's occurrence
  assert.equal(alreadySentForDue(sentAt, spec, now), false)
  assert.equal(sentOccurrenceKey(sentAt, spec), "2026-12-30")
  assert.equal(alreadySentForDue(sentAt, spec, new Date("2026-12-31T00:15:00Z")), true)
})

check("dedupe for quiet-deferred morning delivery maps to the previous day's occurrence", () => {
  const spec = { timeOfDay: "23:00", days: [3], quietStart: "22:00", quietEnd: "06:00", timezone: "UTC" }
  const sentAt = new Date("2026-12-31T06:02:00Z")
  assert.equal(sentOccurrenceKey(sentAt, spec), "2026-12-30")
  assert.equal(alreadySentForDue(sentAt, spec, new Date("2026-12-31T06:10:00Z")), true)
})

check("invalid time zones fall back to UTC instead of throwing", () => {
  assert.equal(safeTimezone("Not/AZone"), "UTC")
  assert.equal(safeTimezone(undefined), "UTC")
  assert.equal(safeTimezone("Africa/Lagos"), "Africa/Lagos")
  const spec = { ...base, timezone: "Not/AZone" }
  assert.equal(reminderDue(spec, new Date("2026-12-30T08:05:00Z")).due, true)
})

console.log(`\nreminder-dispatch checks passed (${passed})`)

// Onboarding defaults: reading at 07:00, Hifz at 09:00 (two-hour pace).
import { DEFAULT_REMINDER_TIMES, formatReminderTimeLabel } from "../src/lib/reminder-defaults"
assert.equal(DEFAULT_REMINDER_TIMES.reading, "07:00")
assert.equal(DEFAULT_REMINDER_TIMES.memorization, "09:00")
assert.equal(formatReminderTimeLabel("07:00"), "7:00 AM")
assert.equal(formatReminderTimeLabel("09:00"), "9:00 AM")
console.log("reminder default times: reading 7:00 AM, Hifz 9:00 AM — ok")
