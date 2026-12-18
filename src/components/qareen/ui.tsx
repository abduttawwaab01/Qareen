'use client'

// Qareen shared UI atoms.
import { useSession } from './store'
import { cn } from '@/lib/utils'
import { useEffect, useRef } from 'react'

export function arabicFontClass(font: string): string {
  if (font === 'amiri') return 'font-amiri'
  if (font === 'amiri-quran') return 'font-amiri-quran'
  return 'font-scheherazade'
}

/** Qur'anic Arabic text honoring user font preferences. */
export function Arabic({
  text,
  size,
  className,
  dir = 'rtl',
}: {
  text: string
  size?: number
  className?: string
  dir?: 'rtl' | 'ltr'
}) {
  const prefs = useSession((s) => s.prefs)
  return (
    <span
      dir={dir}
      className={cn('quran-text', arabicFontClass(prefs.arabicFont), className)}
      style={{ fontSize: size ?? prefs.arabicFontSize, lineHeight: `${prefs.arabicLineHeight}%` }}
    >
      {text}
    </span>
  )
}

/** SVG progress ring (0..1). */
export function Ring({
  value,
  size = 56,
  stroke = 6,
  label,
  sub,
  color = 'var(--primary)',
}: {
  value: number
  size?: number
  stroke?: number
  label?: string
  sub?: string
  color?: string
}) {
  const clamped = Math.max(0, Math.min(1, value))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative flex flex-col items-center gap-1" role="progressbar" aria-valuenow={Math.round(clamped * 100)} aria-valuemin={0} aria-valuemax={100}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          className="transition-all duration-500"
        />
      </svg>
      {label ? <div className="text-xs font-medium">{label}</div> : null}
      {sub ? <div className="text-[10px] text-muted-foreground">{sub}</div> : null}
    </div>
  )
}

/** Bismillah ornamental header for the reader. */
export function BismillahHeader() {
  const prefs = useSession((s) => s.prefs)
  return (
    <div className="text-center py-6">
      <div dir="rtl" className={cn('quran-text', arabicFontClass(prefs.arabicFont))} style={{ fontSize: Math.max(24, prefs.arabicFontSize * 0.8) }}>
        بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
      </div>
      <div className="mt-2 text-gold text-xs tracking-widest">﴾ ﴿</div>
    </div>
  )
}

/** Copy helper with source attribution. */
export function copyAyahToClipboard(surahName: string, ref: string, arabic: string, translation?: string) {
  const text = `"${arabic}"\n\n${translation ? `— ${translation}\n\n` : ''}${surahName} (${ref})\nQur'an text: Tanzil.net (Uthmani Hafs) via AlQuran.cloud · Shared from Qareen`
  void navigator.clipboard.writeText(text)
}

/** Simple scroll-into-view helper for focused ayah. */
export function useFocusRef(active: boolean) {
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (active && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [active])
  return ref
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center py-12', className)} role="status" aria-label="Loading">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  )
}

export function EmptyState({ icon, title, hint }: { icon?: string; title: string; hint?: string }) {
  return (
    <div className="text-center py-16 px-6">
      <div className="text-4xl mb-3" aria-hidden>{icon ?? '✦'}</div>
      <div className="font-medium">{title}</div>
      {hint ? <div className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">{hint}</div> : null}
    </div>
  )
}
