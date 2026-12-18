// Edge-safe password hashing. WebCrypto PBKDF2 for new hashes; pure-JS scrypt
// for verifying hashes created by the legacy custom-auth implementation.
// No `node:crypto`, so this module also runs in Cloudflare Workers.
import { scrypt } from "@noble/hashes/scrypt.js"
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js"

const encoder = new TextEncoder()
const PBKDF2_ITERATIONS = 210_000

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  )
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`
}

async function verifyPbkdf2(
  password: string,
  iterations: number,
  saltHex: string,
  expectedHex: string,
): Promise<boolean> {
  try {
    const salt = hexToBytes(saltHex)
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
      "deriveBits",
    ])
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations },
      key,
      expectedHex.length * 4,
    )
    return timingSafeEqual(new Uint8Array(bits), hexToBytes(expectedHex))
  } catch {
    return false
  }
}

/** Verifies legacy `scrypt$salt$hash` values (Node scryptSync defaults). */
async function verifyLegacyScrypt(password: string, saltHex: string, hashHex: string): Promise<boolean> {
  try {
    const expected = hexToBytes(hashHex)
    const candidate = scrypt(encoder.encode(password), encoder.encode(saltHex), {
      N: 16384,
      r: 8,
      p: 1,
      dkLen: expected.length,
    })
    return timingSafeEqual(candidate, expected)
  } catch {
    return false
  }
}

export async function verifyPassword(
  password: string,
  stored: string | null | undefined,
): Promise<boolean> {
  if (!stored) return false
  const [algo, a, b, c] = stored.split("$")
  if (algo === "pbkdf2" && a && b && c) return verifyPbkdf2(password, Number(a), b, c)
  if (algo === "scrypt" && a && b) return verifyLegacyScrypt(password, a, b)
  return false
}
