import "dotenv/config"
import { defineConfig, env } from "prisma/config"

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DIRECT_URL"),
    // Prisma CLI (migrations, seed, studio) uses the direct, unpooled URL.
    // The Worker runtime uses DATABASE_URL through the Neon driver adapter.
  },
  migrations: {
    seed: "tsx prisma/seed.ts && tsx prisma/seed-tajweed.ts",
  },
})
