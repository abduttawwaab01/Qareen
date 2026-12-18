import { NextRequest } from "next/server"
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth"
import { handleError, ok } from "@/lib/server-utils"

export async function POST(_req: NextRequest) {
  try {
    const res = ok({ signedOut: true })
    res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 })
    return res
  } catch (err) {
    return handleError(err)
  }
}
