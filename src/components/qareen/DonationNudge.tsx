'use client'

// DonationNudge — appears 10 minutes after the app is opened, then no more
// often than once every 4 hours. Always dismissible, never guilt-tripping.
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DONATION, donationIntlWhatsAppUrl, donationWhatsAppUrl } from '@/lib/donation'
import { adminWhatsAppUrl } from '@/lib/contact'
import { toast } from 'sonner'

const OPEN_AT_KEY = 'qareen-open-at'
const COOLDOWN_KEY = 'qareen-donate-cooldown'
const TEN_MINUTES = 10 * 60 * 1000
const COOLDOWN = 4 * 60 * 60 * 1000

export { donationWhatsAppUrl } from '@/lib/donation'

export function DonationNudge() {
  const [visible, setVisible] = useState(false)
  const [mounted, setMounted] = useState(false)
  const shownRef = useRef(false)

  useEffect(() => {
    setMounted(true)
    try {
      const now = Date.now()
      const prev = Number(localStorage.getItem(OPEN_AT_KEY) || 0)
      if (!prev || now - prev > 5 * 60 * 1000) localStorage.setItem(OPEN_AT_KEY, String(now))
    } catch { /* private mode */ }

    const check = () => {
      if (shownRef.current) return
      try {
        if (localStorage.getItem('qareen-donate-debug') === '1') {
          shownRef.current = true; setVisible(true); return
        }
        const openAt = Number(localStorage.getItem(OPEN_AT_KEY) || Date.now())
        const cooldown = Number(localStorage.getItem(COOLDOWN_KEY) || 0)
        if (Date.now() - openAt >= TEN_MINUTES && Date.now() - cooldown >= COOLDOWN) {
          shownRef.current = true
          setVisible(true)
        }
      } catch { /* ignore */ }
    }
    const id = window.setInterval(check, 20_000)
    const t = window.setTimeout(check, 2000)
    return () => { window.clearInterval(id); window.clearTimeout(t) }
  }, [])

  function dismiss() {
    setVisible(false)
    try { localStorage.setItem(COOLDOWN_KEY, String(Date.now())) } catch { /* ignore */ }
  }

  if (!mounted || !visible) return null

  return (
    <div
      role="dialog"
      aria-label="Support Qareen"
      className="fixed bottom-20 sm:bottom-6 right-3 sm:right-6 z-40 w-[min(380px,calc(100vw-24px))] rounded-2xl border border-gold/40 bg-card text-card-foreground shadow-xl p-4 space-y-3 animate-in slide-in-from-bottom-3 fade-in duration-300"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-sm font-medium flex items-center gap-1.5"><span aria-hidden>💚</span> Keep Qareen free for everyone</div>
        <button onClick={dismiss} aria-label="Close donation message" className="text-muted-foreground hover:text-foreground text-sm leading-none px-1">✕</button>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">No ads, no paywalls, no subscriptions — by design. Your sadaqah helps cover hosting and content so every learner stays free. May Allah reward you.</p>
      <DonationCard compact />
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" onClick={dismiss} className={cn('text-muted-foreground ml-auto')}>Maybe later</Button>
      </div>
    </div>
  )
}

export function DonationCard({ compact = false }: { compact?: boolean }) {
  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(DONATION.accountNumber)
      toast.success('Account number copied')
    } catch {
      toast.error('Could not copy — long-press the number to copy it')
    }
  }

  return (
    <div className={cn('rounded-xl border bg-muted/30 p-3 space-y-2', compact ? '' : 'p-4')}>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Donate (Nigeria bank transfer)</div>
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <span className="text-muted-foreground">Bank</span><span className="font-medium">{DONATION.bankName}</span>
        <span className="text-muted-foreground">Account no.</span>
        <button type="button" onClick={copyAccount} className="font-semibold text-primary text-left underline decoration-dotted underline-offset-2" title="Copy account number">
          {DONATION.accountNumberDisplay} <span className="text-[10px] font-normal text-muted-foreground">(tap to copy)</span>
        </button>
        <span className="text-muted-foreground">Account name</span><span className="font-medium">{DONATION.accountName}</span>
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <a href={donationWhatsAppUrl()} target="_blank" rel="noreferrer">
          <Button size="sm" className="bg-[#25D366] hover:bg-[#20bd5a] text-white">💬 Send receipt on WhatsApp</Button>
        </a>
        <a href={donationIntlWhatsAppUrl()} target="_blank" rel="noreferrer">
          <Button size="sm" variant="outline">Outside Nigeria? WhatsApp the super admin</Button>
        </a>
      </div>
      <p className="text-[10px] text-muted-foreground leading-relaxed">Need a different account or channel (especially outside Nigeria)? Tap the WhatsApp button to meet/support the super admin directly and get the right details.</p>
    </div>
  )
}
