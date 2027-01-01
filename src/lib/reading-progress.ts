// Pure helpers for per-surah reading position, seen-ayah completion and time.

export function parseSeenAyahs(json: string | null | undefined): number[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((n): n is number => Number.isInteger(n) && n > 0)
  } catch {
    return []
  }
}

export function mergeSeenAyahs(existing: number[], incoming: unknown, ayahCount: number): number[] {
  const set = new Set(existing.filter((n) => Number.isInteger(n) && n >= 1 && n <= ayahCount))
  if (Array.isArray(incoming)) {
    for (const value of incoming) {
      const n = Number(value)
      if (Number.isInteger(n) && n >= 1 && n <= ayahCount) set.add(n)
    }
  }
  return [...set].sort((a, b) => a - b)
}

export function isSurahComplete(seen: number[], ayahCount: number): boolean {
  if (!Number.isInteger(ayahCount) || ayahCount <= 0) return false
  if (seen.length < ayahCount) return false
  const set = new Set(seen)
  for (let i = 1; i <= ayahCount; i += 1) if (!set.has(i)) return false
  return true
}

export function formatReadingTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}
