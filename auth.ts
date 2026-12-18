// Auth.js v5 (NextAuth) — Credentials provider with JWT sessions.
// The custom /api/auth/* endpoints remain as thin compatibility wrappers so
// the existing client store does not need to be rewritten.
import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { getDb } from "@/lib/db"
import { verifyPassword } from "@/lib/password"
import { USE_SECURE_COOKIES } from "@/lib/auth-constants"

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  useSecureCookies: USE_SECURE_COOKIES,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/" },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: { email: {}, password: {} },
      authorize: async (credentials) => {
        const email = String(credentials?.email ?? "").trim().toLowerCase()
        const password = String(credentials?.password ?? "")
        if (!email || !password) return null
        const user = await getDb().user.findUnique({ where: { email } })
        if (!user || user.status !== "ACTIVE") return null
        if (!(await verifyPassword(password, user.passwordHash))) return null
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          locale: user.locale,
          verified: !!user.emailVerifiedAt,
          sessionVersion: user.sessionVersion,
          isSuperAdmin: user.isSuperAdmin,
        }
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id
        token.id = user.id
        token.role = user.role
        token.locale = user.locale
        token.verified = user.verified
        token.sv = user.sessionVersion
        token.sa = user.isSuperAdmin
      }
      return token
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) ?? (token.sub as string)
        session.user.role = (token.role as string) ?? "LEARNER"
        session.user.locale = (token.locale as string) ?? "en"
        session.user.verified = (token.verified as boolean) ?? false
        session.user.sessionVersion = (token.sv as number) ?? 0
        session.user.isSuperAdmin = (token.sa as boolean) ?? false
      }
      return session
    },
  },
})
