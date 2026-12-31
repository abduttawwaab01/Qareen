'use client'

// Hide Words and Recall drills for the Hifz session. Both use the canonical
// displayed Mushaf words and never alter the Qur'anic text.

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { HIDE_PERCENTS, firstArabicLetter, hiddenWordIndices, wordKey, type HidePercent } from '@/lib/hifz-drills'

export type DrillAyah = {
  number: number
  words: string[]
  translation?: string | null
}

type HideWordsProps = {
  ayat: DrillAyah[]
  percent: HidePercent
  revealed: Set<string>
  onPercentChange: (percent: HidePercent) => void
  onReveal: (key: string) => void
}

function AyahFrame({ children, number }: { children: React.ReactNode; number: number }) {
  return (
    <div dir="rtl" lang="ar" className="rounded-2xl border bg-primary/[0.03] p-4">
      <div className="flex flex-wrap gap-x-2 gap-y-2.5 leading-loose justify-start items-center">
        {children}
        <span className="quran-text text-gold text-xl px-0.5" aria-hidden="true">﴿{number}﴾</span>
      </div>
    </div>
  )
}

export function HideWordsDrill({ ayat, percent, revealed, onPercentChange, onReveal }: HideWordsProps) {
  return (
    <div className="space-y-3" data-testid="hide-words-drill">
      <p className="text-xs text-muted-foreground">
        Choose how much of the ayah to hide, then recite it from memory. Tap any hidden word when you need to peek.
      </p>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Hide words percentage">
        <button
          type="button"
          onClick={() => onPercentChange(0)}
          aria-pressed={percent === 0}
          className={cn(
            'rounded-full border px-3 py-1.5 text-xs min-h-[34px] transition-colors',
            percent === 0 ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted/60',
          )}
        >
          All shown
        </button>
        {HIDE_PERCENTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPercentChange(p)}
            aria-pressed={percent === p}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs min-h-[34px] transition-colors',
              percent === p ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-muted/60',
            )}
          >
            Hide {p}%
          </button>
        ))}
      </div>

      {ayat.map((a) => {
        const hidden = new Set(hiddenWordIndices(a.words.length, percent))
        return (
          <div key={a.number} className="space-y-2">
            <AyahFrame number={a.number}>
              {a.words.map((word, i) => {
                const key = wordKey(a.number, i)
                const isHidden = hidden.has(i)
                if (isHidden && !revealed.has(key)) {
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onReveal(key)}
                      aria-label={`Reveal hidden word ${i + 1}`}
                      className="rounded-md border border-dashed border-muted-foreground/50 bg-muted/35 px-2 py-0.5 text-muted-foreground hover:bg-muted/60 min-h-[34px] min-w-[2.4rem] transition-colors"
                    >
                      <span aria-hidden="true">•••</span>
                    </button>
                  )
                }
                return (
                  <span
                    key={i}
                    className={cn(
                      'quran-text font-scheherazade text-xl sm:text-2xl px-0.5 [unicode-bidi:isolate] rounded-md',
                      isHidden && 'bg-primary/10 text-primary px-1.5',
                    )}
                  >
                    {word}
                  </span>
                )
              })}
            </AyahFrame>
            {a.translation && (
              <p className="text-xs text-muted-foreground text-left" dir="ltr">{a.number}. {a.translation}</p>
            )}
          </div>
        )
      })}
    </div>
  )
}

type RecallProps = {
  ayat: DrillAyah[]
  revealed: Set<string>
  onReveal: (key: string) => void
  onRevealAll: () => void
  onReset: () => void
}

export function RecallDrill({ ayat, revealed, onReveal, onRevealAll, onReset }: RecallProps) {
  const total = ayat.reduce((sum, a) => sum + a.words.length, 0)
  const shown = ayat.reduce((sum, a) => sum + a.words.filter((_, i) => revealed.has(wordKey(a.number, i))).length, 0)
  const allRevealed = total > 0 && shown === total

  return (
    <div className="space-y-3" data-testid="recall-drill">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Recite from memory. Tap a word to open it — only its first letter is shown as a hint.
        </p>
        <Badge variant="outline" className="text-[10px]">{shown} of {total} revealed</Badge>
      </div>
      {ayat.map((a) => (
        <AyahFrame key={a.number} number={a.number}>
          {a.words.map((word, i) => {
            const key = wordKey(a.number, i)
            const isRevealed = revealed.has(key)
            if (!isRevealed) {
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => onReveal(key)}
                  aria-label={`Reveal word ${i + 1}, starts with ${firstArabicLetter(word)}`}
                  className="quran-text font-scheherazade text-xl sm:text-2xl rounded-md border border-dashed border-muted-foreground/50 bg-muted/35 text-muted-foreground px-2.5 py-0.5 min-h-[34px] min-w-[2.2rem] hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors [unicode-bidi:isolate]"
                >
                  {firstArabicLetter(word)}
                  <span aria-hidden="true">…</span>
                </button>
              )
            }
            return (
              <span
                key={i}
                className="quran-text font-scheherazade text-xl sm:text-2xl px-1 rounded-md bg-primary/10 text-primary [unicode-bidi:isolate]"
              >
                {word}
              </span>
            )
          })}
        </AyahFrame>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onRevealAll} disabled={allRevealed}>
          Reveal all
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onReset} disabled={shown === 0}>
          Hide again
        </Button>
      </div>
    </div>
  )
}
