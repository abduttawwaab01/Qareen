// Qareen — shared etiquette (adab) guard for community text: posts & comments.
// Etiquette, not surveillance: the goal is a gentle, safe space for everyone.

/** Words that contradict the gentle tone of the space. Deliberately small. */
const ADAB_BLOCKLIST = [
  "stupid", "idiot", "kafir", "disgusting", "hate you",
  "shut up", "fool", "dumb", "hypocrite", "misguided", "liar",
]

/** Contact info / links are rejected — the feed is for encouragement, not solicitation, and minors use it too. */
const CONTACT_RE = /[\w.+-]+@[\w-]+\.[\w.-]+|(?:https?:\/\/|www\.)\S+|\+?\d[\d\s().-]{7,}\d/

export type AdabResult = { ok: true } | { ok: false; error: string }

export function checkAdab(text: string): AdabResult {
  const t = (text ?? "").trim()
  if (CONTACT_RE.test(t)) {
    return {
      ok: false,
      error:
        "For everyone's privacy and safety, posts and comments cannot contain phone numbers, emails, or links. To share contact details, ask the admin for help.",
    }
  }
  const lower = t.toLowerCase()
  const harsh = ADAB_BLOCKLIST.find((w) => lower.includes(w))
  if (harsh) {
    return { ok: false, error: "Let's keep this space gentle and kind — please rephrase without harsh words." }
  }
  return { ok: true }
}
