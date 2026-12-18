// Qareen — outbound HTTP helper for server-side external content.
// Fetch-only (works on Vercel serverless and locally). Only documented, public
// endpoints are ever requested.
export async function externalGet(url: string, timeoutMs = 12_000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "QareenContentProxy/1.0" },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    })
    if (!res.ok) return null
    return await res.text()
  } catch {
    return null
  }
}

export async function externalHeadOk(url: string, timeoutMs = 10_000): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    })
    return res.ok
  } catch {
    return false
  }
}

/** Fetch JSON with a parse guard. */
export async function externalJson<T>(url: string, timeoutMs = 12_000): Promise<T | null> {
  const raw = await externalGet(url, timeoutMs)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
