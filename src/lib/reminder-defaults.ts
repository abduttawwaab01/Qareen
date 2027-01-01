// Default daily reminder times, shared by onboarding, the reminders API and
// the Notifications settings UI. Reading and Hifz are spaced two hours apart
// so the two reminders never arrive at the same moment.
export const DEFAULT_REMINDER_TIMES: Record<string, string> = {
  reading: "07:00",
  memorization: "09:00",
}

/** Fallback for the other reminder kinds that are configured manually. */
export const FALLBACK_REMINDER_TIME = "08:00"

export function defaultReminderTime(kind: string): string {
  return DEFAULT_REMINDER_TIMES[kind] ?? FALLBACK_REMINDER_TIME
}

/** "07:00" → "7:00 AM" for friendly copy. */
export function formatReminderTimeLabel(timeOfDay: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(timeOfDay ?? "").trim())
  if (!m) return timeOfDay
  const h = Number(m[1])
  const min = m[2]
  const suffix = h >= 12 ? "PM" : "AM"
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${min} ${suffix}`
}
