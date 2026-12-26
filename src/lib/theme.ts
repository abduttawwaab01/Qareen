// Client-side theme selection (light / dark / follow system).
// Stored per device so the toggle works for guests and signed-in users alike.
// The inline bootstrap in app/layout.tsx applies the same choice before paint.

export type ThemeChoice = 'light' | 'dark' | 'system'

export const THEME_STORAGE_KEY = 'qareen:theme'
export const THEME_EVENT = 'qareen:theme'

export function isThemeChoice(v: unknown): v is ThemeChoice {
  return v === 'light' || v === 'dark' || v === 'system'
}

export function getStoredTheme(): ThemeChoice | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemeChoice(raw) ? raw : null
  } catch {
    return null
  }
}

export function prefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function isDarkTheme(choice: ThemeChoice): boolean {
  return choice === 'dark' || (choice === 'system' && prefersDark())
}

export function applyTheme(choice: ThemeChoice) {
  if (typeof document === 'undefined') return
  const dark = isDarkTheme(choice)
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
}

export function setThemeChoice(choice: ThemeChoice) {
  if (typeof window !== 'undefined') {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, choice) } catch { /* storage blocked */ }
  }
  applyTheme(choice)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ThemeChoice>(THEME_EVENT, { detail: choice }))
  }
}

export function currentTheme(): ThemeChoice {
  return getStoredTheme() ?? 'light'
}
