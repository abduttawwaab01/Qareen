// Qareen — official administrator contact (single source of truth).
// The admin is the owner of the platform: Odebunmi Tawwaab.
// All "contact the admin" surfaces in the app must use these constants.

export const ADMIN_NAME = "Odebunmi Tawwaab"

/** Nigerian local display format, as the admin published it. */
export const ADMIN_PHONE_DISPLAY = "0915 292 9772"

/** wa.me expects the international form without "+" or leading zero (Nigeria = +234). */
export const ADMIN_WHATSAPP_INTL = "2349152929772"

export function adminWhatsAppUrl(purpose?: string): string {
  const base = `https://wa.me/${ADMIN_WHATSAPP_INTL}`
  const greeting = `As-salamu alaykum ${ADMIN_NAME}, I am writing from the Qareen app`
  const msg = purpose ? `${greeting} about ${purpose}.` : `${greeting}.`
  return `${base}?text=${encodeURIComponent(msg)}`
}

/** Standard copy shown wherever users may need the admin. */
export const ADMIN_CONTACT_NOTE =
  `Admin: ${ADMIN_NAME} — WhatsApp ${ADMIN_PHONE_DISPLAY}`
