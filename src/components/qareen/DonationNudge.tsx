'use client'

// DonationNudge — appears 10 minutes after the app is opened, then no more
// often than once every 4 hours. Always dismissible, never guilt-tripping:
// "then every other thing remains the same" — same WhatsApp channel as the
// mobile app, same gentle cadence.
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const OPEN_AT_KEY = 'qareen-open-at'
const COOLDOWN_KEY = 'qareen-donate-cooldown'
const TEN_MINUTES = 10 * 60 * 1000
const COOLDOWN = 4 * 60 * 60 * 1000

const DONATE_WHATSAPP_INTL = '2349033460322' // donations channel (same as the mobile app)
const DONATE_GREETING =
  'Assalamu alaykum! I would like to donate to support the Qareen Qur’an learning app. Please share how I can contribute.'

export function donationWhatsAppUrl(): string {
  return `https://wa.me/${DONATE_WHATSAPP_INTL}?text=${encodeURIComponent(DONATE_GREETING)}`
}

export function DonationNudge() {
  const [visible, setVisible] = useState(false)
  const [mounted, setMounted] = useState(false)
  const shownRef = useRef(false)

  useEffect(() => {
    setMounted(true)
    try {
      const now = Date.now()
      const prev = Number(localStorage.getItem(OPEN_AT_KEY) || 0)
      // a fresh open (not an immediate reload) restarts the 10-minute clock
      if (!prev || now - prev > 5 * 60 * 1000) localStorage.setItem(OPEN_AT_KEY, String(now))
    } catch {
      /* private mode */
    }

    const check = () => {
      if (shownRef.current) return
      try {
        // QA hook (mirrors the mobile app's debug switch): seed with '1' to preview the banner
        if (localStorage.getItem('qareen-donate-debug') === '1') {
          shownRef.current = true
          setVisible(true)
          return
        }
        const openAt = Number(localStorage.getItem(OPEN_AT_KEY) || Date.now())
        const cooldown = Number(localStorage.getItem(COOLDOWN_KEY) || 0)
        if (Date.now() - openAt >= TEN_MINUTES && Date.now() - cooldown >= COOLDOWN) {
          shownRef.current = true
          setVisible(true)
        }
      } catch {
        /* ignore storage errors */
      }
    }
    const id = window.setInterval(check, 20_000)
    const t = window.setTimeout(check, 2000)
    return () => {
      window.clearInterval(id)
      window.clearTimeout(t)
    }
  }, [])

  function dismiss() {
    setVisible(false)
    try {
      localStorage.setItem(COOLDOWN_KEY, String(Date.now()))
    } catch {
      /* ignore */
    }
  }

  if (!mounted || !visible) return null

  return (
    <div
      role="dialog"
      aria-label="Support Qareen"
      className="fixed bottom-20 sm:bottom-6 right-3 sm:right-6 z-40 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-gold/40 bg-card text-card-foreground shadow-xl p-4 space-y-2.5 animate-in slide-in-from-bottom-3 fade-in duration-300"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-sm font-medium flex items-center gap-1.5">
          <span aria-hidden>💚</span> Keep Qareen free for everyone
        </div>
        <button onClick={dismiss} aria-label="Close donation message" className="text-muted-foreground hover:text-foreground text-sm leading-none px-1">
          ✕
        </button>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">
        No ads, no paywalls, no subscriptions — by design. Your sadaqah covers hosting and content so every learner stays free, anytime. May Allah reward you.
      </p>
      <div className="flex items-center gap-2">
        <a href={donationWhatsAppUrl()} target="_blank" rel="noreferrer" className="flex-1">
          <Button size="sm" className="w-full bg-[#25D366] hover:bg-[#20bd5a] text-white">💬 Donate via WhatsApp</Button>
        </a>
        <Button size="sm" variant="ghost" onClick={dismiss} className={cn('text-muted-foreground')}>Maybe later</Button>
      </div>
    </div>
  )
}
