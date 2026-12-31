// Lightweight app-wide change notifications for admin-managed content.
// Same-tab listeners hear the CustomEvent immediately; other open tabs hear
// the `storage` event fired when the version key changes.

export type AppEvent = 'ads' | 'announcements'

const EVENT_NAME: Record<AppEvent, string> = {
  ads: 'qareen:ads-changed',
  announcements: 'qareen:announcements-changed',
}

const STORAGE_KEY: Record<AppEvent, string> = {
  ads: 'qareen:ads-version',
  announcements: 'qareen:announcements-version',
}

export function broadcastAppEvent(event: AppEvent): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(EVENT_NAME[event]))
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.setItem(STORAGE_KEY[event], `${Date.now()}:${Math.random()}`)
  } catch {
    /* storage may be unavailable */
  }
}

export function subscribeAppEvent(event: AppEvent, handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const name = EVENT_NAME[event]
  const key = STORAGE_KEY[event]
  const onStorage = (e: StorageEvent) => {
    if (e.key === key) handler()
  }
  window.addEventListener(name, handler)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(name, handler)
    window.removeEventListener('storage', onStorage)
  }
}
