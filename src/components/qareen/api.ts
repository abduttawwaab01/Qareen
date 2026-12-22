'use client'

// Qareen API client — unwraps the { ok, data } envelope, typed helpers.
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  })
  let body: { ok?: boolean; data?: T; error?: string } = {}
  try {
    body = await res.json()
  } catch {
    /* non-JSON */
  }
  if (!res.ok || body.ok === false) {
    throw new ApiError(body.error || `Request failed (${res.status})`, res.status)
  }
  return body.data as T
}

export const apiGet = <T = unknown>(path: string) => api<T>(path)
export const apiPost = <T = unknown>(path: string, data?: unknown) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(data ?? {}) })
export const apiPatch = <T = unknown>(path: string, data?: unknown) =>
  api<T>(path, { method: 'PATCH', body: JSON.stringify(data ?? {}) })
export const apiDelete = <T = unknown>(path: string, data?: unknown) =>
  api<T>(path, { method: 'DELETE', body: data === undefined ? undefined : JSON.stringify(data) })

// ── tiny data hook (avoids provider boilerplate; app-scale caching is fine) ──
import { useCallback, useEffect, useRef, useState } from 'react'

export function useApiData<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(!!path)
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)

  const load = useCallback(() => {
    if (!path) {
      setLoading(false)
      return
    }
    const id = ++seq.current
    setLoading(true)
    setError(null)
    apiGet<T>(path)
      .then((d) => {
        if (seq.current === id) setData(d)
      })
      .catch((e: Error) => {
        if (seq.current === id) setError(e.message)
      })
      .finally(() => {
        if (seq.current === id) setLoading(false)
      })
  }, [path])

  useEffect(() => {
    // defer to a microtask so state updates never run synchronously in the effect
    const id = window.setTimeout(load, 0)
    return () => window.clearTimeout(id)
  }, [path])

  return { data, loading, error, refetch: load, setData }
}
