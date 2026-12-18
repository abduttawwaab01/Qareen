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

/**
 * Compatibility proxy so the existing ~50 route handlers can keep using
 * `db.model...` unchanged. Every property access resolves the current
 * request's client; no client is retained at module scope.
 */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getDb()
    const value = Reflect.get(client, prop, client)
    return typeof value === "function" ? value.bind(client) : value
  },
})
