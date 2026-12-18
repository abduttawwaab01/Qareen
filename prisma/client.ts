import "dotenv/config"
import { PrismaClient } from "@prisma/client"
import { PrismaNeon } from "@prisma/adapter-neon"

/** Node-side client for CLI scripts (migrations, seed, verification). */
export function createNodeClient(): PrismaClient {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("Set DIRECT_URL (preferred) or DATABASE_URL before running Prisma CLI scripts")
  }
  return new PrismaClient({ adapter: new PrismaNeon({ connectionString }) })
}
