// Public Web Push configuration — the VAPID public key the browser needs to
// subscribe (public by design), and whether the server can send pushes.
import { ok } from "@/lib/server-utils"
import { getPushKeys } from "@/lib/push-server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET() {
  try {
    const { publicKey } = await getPushKeys()
    return ok({ publicKey, ready: true })
  } catch {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null
    return ok({ publicKey, ready: !!publicKey && !!process.env.VAPID_PRIVATE_KEY })
  }
}
