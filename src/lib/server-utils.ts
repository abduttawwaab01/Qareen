// Qareen — small server helpers: JSON responses, rate limiting, activity logging.
import { NextRequest, NextResponse } from "next/server"
import { AuthError } from "@/lib/auth"

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init)
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status })
}

export function handleError(err: unknown) {
  if (err instanceof AuthError) return fail(err.message, err.status)
  console.error("[qareen-api]", err)
  const message = err instanceof Error ? err.message : "Unexpected error"
  return fail(message, 500)
}

// ─── in-memory rate limiter (per process; production uses a durable store) ───
const buckets = new Map<string, { count: number; resetAt: number }>()

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const b = buckets.get(key)
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  if (b.count >= limit) return false
  b.count += 1
  return true
}

export function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"
}

export async function readJson<T>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T
  } catch {
    throw new AuthError("Invalid JSON body", 400)
  }
}

export function todayKey(tzOffsetMinutes = 0): string {
  const d = new Date(Date.now() - tzOffsetMinutes * 60000)
  return d.toISOString().slice(0, 10)
}

export async function bumpDailyActivity(
  userId: string,
  field: "ayahRead" | "minutesRead" | "ayahMemorized" | "revisionsDone" | "quizzesTaken" | "tajweedLessons",
  amount: number,
  dateKey?: string,
) {
  const { db } = await import("@/lib/db")
  const date = dateKey || todayKey()
  const existing = await db.dailyActivity.findUnique({ where: { userId_date: { userId, date } } })
  if (existing) {
    await db.dailyActivity.update({ where: { id: existing.id }, data: { [field]: { increment: amount } } })
  } else {
    await db.dailyActivity.create({ data: { userId, date, [field]: amount } })
  }
}
