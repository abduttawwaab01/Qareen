'use client'

export type HifzFocusLock = {
  sessionId: string
  queue: string[]
  currentIndex: number
  completed: string[]
  startedAt: string
}

const KEY = 'qareen:hifz-focus'

export function readFocusLock(): HifzFocusLock | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw)
    if (!v || !v.sessionId || !Array.isArray(v.queue)) return null
    return v as HifzFocusLock
  } catch { return null }
}

export function writeFocusLock(lock: HifzFocusLock | null) {
  if (typeof window === 'undefined') return
  try {
    if (!lock) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(lock))
  } catch {}
  window.dispatchEvent(new CustomEvent('qareen:focus-lock'))
}

export function isFocusActive(lock: HifzFocusLock | null): boolean {
  if (!lock) return false
  // active if queue not fully completed
  const done = new Set(lock.completed || [])
  return (lock.queue || []).some((id) => !done.has(id))
}
