'use client'

// Qareen hash router — deep-linkable SPA navigation within the single served route.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { readFocusLock, isFocusActive } from './hifzFocus'

function focusBlocksNavigation(targetPath: string): boolean {
  const lock = readFocusLock()
  if (!isFocusActive(lock)) return false
  return !targetPath.startsWith('/hifz/session')
}

export type RouteState = { path: string; query: Record<string, string> }

export function parseHash(hash: string): RouteState {
  let h = hash.replace(/^#/, '')
  if (!h.startsWith('/')) h = '/' + h
  const [path, qs] = h.split('?')
  const query: Record<string, string> = {}
  if (qs) {
    for (const pair of qs.split('&')) {
      const [k, v] = pair.split('=')
      if (k) query[decodeURIComponent(k)] = decodeURIComponent(v ?? '')
    }
  }
  return { path: path || '/', query }
}

function buildHash(path: string, query?: Record<string, string | number | undefined>): string {
  let h = path.startsWith('/') ? path : '/' + path
  const entries = Object.entries(query ?? {}).filter(([, v]) => v !== undefined && v !== '')
  if (entries.length) {
    h += '?' + entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')
  }
  return h
}

const RouterCtx = createContext<{
  route: RouteState
  navigate: (path: string, query?: Record<string, string | number | undefined>) => void
  replace: (path: string, query?: Record<string, string | number | undefined>) => void
}>({ route: { path: '/', query: {} }, navigate: () => {}, replace: () => {} })

export function RouterProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<RouteState>({ path: '/', query: {} })
  useEffect(() => {
    const update = () => {
      const next = parseHash(window.location.hash)
      if (focusBlocksNavigation(next.path)) {
        const url = new URL(window.location.href)
        url.hash = buildHash('/hifz/session')
        window.history.replaceState(null, '', url.toString())
        setRoute(parseHash(url.hash))
        return
      }
      setRoute(next)
    }
    update()
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  const navigate = useCallback((path: string, query?: Record<string, string | number | undefined>) => {
    if (focusBlocksNavigation(path)) {
      window.location.hash = buildHash('/hifz/session')
      return
    }
    window.location.hash = buildHash(path, query)
    window.scrollTo({ top: 0 })
  }, [])
  const replace = useCallback((path: string, query?: Record<string, string | number | undefined>) => {
    if (focusBlocksNavigation(path)) {
      path = '/hifz/session'
      query = undefined
    }
    const url = new URL(window.location.href)
    url.hash = buildHash(path, query)
    window.history.replaceState(null, '', url.toString())
    setRoute(parseHash(url.hash))
  }, [])

  return <RouterCtx.Provider value={{ route, navigate, replace }}>{children}</RouterCtx.Provider>
}

export function useRouter() {
  return useContext(RouterCtx)
}

export function hrefFor(path: string, query?: Record<string, string | number | undefined>): string {
  return '#' + buildHash(path, query)
}

export function Link({
  to,
  query,
  children,
  className,
  ariaLabel,
}: {
  to: string
  query?: Record<string, string | number | undefined>
  children: ReactNode
  className?: string
  ariaLabel?: string
}) {
  return (
    <a href={hrefFor(to, query)} className={className} aria-label={ariaLabel}>
      {children}
    </a>
  )
}
