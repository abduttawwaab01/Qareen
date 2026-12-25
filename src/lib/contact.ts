// Qareen — official platform contact (single source of truth).
// Do not expose personal admin identity in the public UI.

export const ADMIN_NAME = "Qareen Admin"

/** Nigerian local display format. */
export const ADMIN_PHONE_DISPLAY = "0915 292 9772"

/** wa.me expects the international form without "+" or leading zero (Nigeria = +234). */
export const ADMIN_WHATSAPP_INTL = "2349152929772"

export function adminWhatsAppUrl(purpose?: string, customGreeting?: string): string {
  const base = `https://wa.me/${ADMIN_WHATSAPP_INTL}`
  const greeting = customGreeting || "As-salamu alaykum, I am writing from the Qareen app"
  const msg = purpose && !customGreeting ? `${greeting} about ${purpose}.` : greeting
  return `${base}?text=${encodeURIComponent(msg)}`
}

/** Standard copy shown wherever users may need the admin. */
export const ADMIN_CONTACT_NOTE = `WhatsApp ${ADMIN_PHONE_DISPLAY}`
