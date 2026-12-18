import type { DefaultSession } from "next-auth"

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string
      role: string
      locale: string
      verified: boolean
      sessionVersion: number
      isSuperAdmin: boolean
    }
  }
  interface User {
    role: string
    locale: string
    verified: boolean
    sessionVersion: number
    isSuperAdmin: boolean
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string
    role?: string
    locale?: string
    verified?: boolean
    sv?: number
    sa?: boolean
  }
}
