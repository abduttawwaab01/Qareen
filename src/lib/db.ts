import { cache } from "react"
import { PrismaClient } from "@prisma/client"
import { PrismaNeon } from "@prisma/adapter-neon"

/**
 * Neon serverless driver + Prisma driver adapter. A fresh client is created per
 * request (never a module-global pool — Workers isolates are short-lived and a
 * cross-request client causes "I/O on behalf of a different request" errors).
 */
export const getDb = cache(() => {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error("DATABASE_URL is not configured")
  const adapter = new PrismaNeon({ connectionString })
  return new PrismaClient({ adapter, log: ["error", "warn"] })
})

// Neon's serverless WebSocket can occasionally close between acquisition and
// query execution (especially on cold starts). Reads are safe to retry; writes
// are not retried to avoid duplicate side effects.
const READ_METHODS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "groupBy",
  "aggregate",
  "$queryRaw",
  "$queryRawUnsafe",
])

const TRANSIENT_DB_ERROR =
  /connection terminated|connection.*closed|websocket.*closed|ECONNRESET|ETIMEDOUT|P1017|server closed the connection unexpectedly/i

function isTransientDbError(error: unknown): boolean {
  return error instanceof Error && TRANSIENT_DB_ERROR.test(error.message)
}

async function retryRead<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await run()
    } catch (error) {
      if (attempt === 2 || !isTransientDbError(error)) throw error
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)))
    }
  }
  throw new Error("Unreachable")
}

function bindDelegate(delegate: unknown) {
  return new Proxy(delegate as object, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)
      if (typeof value !== "function") return value
      const fn = value as (...args: unknown[]) => Promise<unknown>
      if (READ_METHODS.has(String(prop))) {
        return (...args: unknown[]) => retryRead(() => Promise.resolve(fn.apply(target, args)))
      }
      return fn.bind(target)
    },
  })
}

/**
 * Compatibility proxy so the existing ~50 route handlers can keep using
 * `db.model...` unchanged. Every property access resolves the current
 * request's client; no client is retained at module scope.
 */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getDb()
    const value = Reflect.get(client, prop, client)
    if (typeof value === "function") {
      const fn = value as (...args: unknown[]) => Promise<unknown>
      if (READ_METHODS.has(String(prop))) {
        return (...args: unknown[]) => retryRead(() => Promise.resolve(fn.apply(client, args)))
      }
      return fn.bind(client)
    }
    if (value && typeof value === "object") return bindDelegate(value)
    return value
  },
})
