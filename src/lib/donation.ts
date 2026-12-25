import { adminWhatsAppUrl } from './contact'

// Public donation details (Skoolar Technologies / Qareen). Safe to ship in client.
export const DONATION = {
  bankName: 'PalmPay',
  accountNumber: '9554465357',
  accountNumberDisplay: '955 4465 357',
  accountName: 'SKOOLAR TECHNOLOGIES',
  currency: 'NGN',
  whatsappIntl: '2349033460322',
} as const

const DONATE_GREETING =
  'Assalamu alaykum! I would like to donate to support the Qareen Qur’an learning app. Please share how I can contribute.'

const INTL_GREETING =
  'Assalamu alaykum! I am outside Nigeria and would like to donate to support Qareen. Please share the account details I can use.'

export function donationWhatsAppUrl(): string {
  return `https://wa.me/${DONATION.whatsappIntl}?text=${encodeURIComponent(DONATE_GREETING)}`
}

/** Outside-Nigeria / different-account enquiries go to the super admin directly. */
export function donationIntlWhatsAppUrl(): string {
  return adminWhatsAppUrl('donating to Qareen from outside Nigeria / alternative account details', INTL_GREETING)
}
