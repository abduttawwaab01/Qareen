'use client'

// FillMissingWords — canonical ayah words with several blanks. Tap a blank to
// choose from four options (one correct, three distractors from the ayah),
// fill every blank, and get an immediate result. Quran text stays verbatim
// (Tanzil Uthmani); only the hidden blanks are interactive.

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

export type FillResult = { correct: number; total: number; passed: boolean }

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const out = arr.slice()
  let s = seed || 1
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0
    const j = s % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function hashText(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

export function FillMissingWords({
  words,
  onResult,
  onPlayReference,
}: {
  words: string[]
  onResult?: (result: FillResult) => void
  onPlayReference?: () => void
}) {
  const seed = useMemo(() => hashText(words.join(' ')), [words])

  const puzzle = useMemo(() => {
    const n = words.length
    if (n < 4) return { blanks: [] as number[], choices: {} as Record<number, string[]> }
    const target = Math.max(2, Math.min(6, Math.round(n * 0.4)))
    // Prefer every other word so the blanks are well distributed (matches Android app).
    const even = words.map((_, i) => i).filter((i) => i % 2 === 0 && i > 0 && i < n - 1)
    const odd = words.map((_, i) => i).filter((i) => i % 2 === 1 && i > 0 && i < n - 1)
    const blankSet = new Set(seededShuffle(even.length >= target ? even : even.concat(odd), seed).slice(0, target))
    const blanks = words.map((_, i) => i).filter((i) => blankSet.has(i))
    const pool = Array.from(new Set(words.filter((_, i) => !blankSet.has(i)))).filter((w) => w.length > 1)
    const choices: Record<number, string[]> = {}
    blanks.forEach((idx, k) => {
      const distractors = seededShuffle(pool.filter((w) => w !== words[idx]), seed + k * 7919).slice(0, 3)
      choices[idx] = seededShuffle([words[idx], ...distractors], seed + k * 104729 + 17)
    })
    return { blanks, choices }
  }, [words, seed])

  const [filled, setFilled] = useState<Record<number, string>>({})
  const [active, setActive] = useState<number | null>(null)
  const [result, setResult] = useState<FillResult | null>(null)

  // Reset when passage changes.
  useEffect(() => { setFilled({}); setActive(null); setResult(null) }, [seed])

  const total = puzzle.blanks.length
  const complete = total > 0 && Object.keys(filled).length === total

  function choose(idx: number, choice: string) {
    const next = { ...filled, [idx]: choice }
    setFilled(next)
    setActive(null)
    if (Object.keys(next).length === total) {
      const correct = puzzle.blanks.filter((i) => next[i] === words[i]).length
      const res: FillResult = { correct, total, passed: correct === total }
      setResult(res)
      onResult?.(res)
      toast[res.passed ? 'success' : 'error'](
        res.passed ? 'All blanks correct ✓' : `${correct} of ${total} blanks correct — review the highlighted words.`,
      )
    }
  }

  function retry() { setFilled({}); setActive(null); setResult(null) }

  return (
    <div className="space-y-3" data-testid="fill-missing-words">
      <p className="text-sm text-muted-foreground">
        Some words are missing from the ayah. Tap a blank, then choose the correct word from the options. Fill every blank to see your result.
      </p>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">This passage is too short for the blank-filling exercise.</p>
      ) : (
        <>
          <div dir="rtl" lang="ar" className="rounded-xl border bg-primary/[0.03] p-4 min-h-[5rem]">
            <div className="flex flex-wrap gap-x-2 gap-y-2 leading-loose justify-start">
              {words.map((w, i) => {
                const isBlank = puzzle.blanks.includes(i)
                if (!isBlank) {
                  return <span key={i} className="quran-text font-scheherazade text-xl sm:text-2xl px-0.5 [unicode-bidi:isolate]">{w}</span>
                }
                const val = filled[i]
                const chosen = val !== undefined
                const ok = val === w
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActive(active === i ? null : i)}
                    className={cn(
                      'quran-text font-scheherazade text-xl sm:text-2xl rounded-md px-2 py-0.5 border transition-colors [unicode-bidi:isolate]',
                      active === i && 'border-primary ring-2 ring-primary/30 bg-primary/10',
                      chosen && ok && 'border-primary/60 bg-primary/15 text-primary',
                      chosen && !ok && 'border-destructive/60 bg-destructive/15 text-destructive',
                      !chosen && active !== i && 'border-dashed border-muted-foreground/50 text-muted-foreground hover:bg-muted/40',
                    )}
                    aria-label={chosen ? `Blank ${i + 1}: ${val}` : `Choose missing word ${i + 1}`}
                  >
                    {chosen ? val : active === i ? '▾ pick' : '____'}
                  </button>
                )
              })}
            </div>
          </div>

          {active !== null && (
            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Choose the word for blank {puzzle.blanks.indexOf(active) + 1} of {total}</div>
              <div className="grid grid-cols-2 gap-2">
                {(puzzle.choices[active] || []).map((choice, j) => (
                  <button
                    key={`${active}-${j}`}
                    type="button"
                    onClick={() => choose(active, choice)}
                    className="rounded-xl border py-3 px-3 text-right hover:bg-muted/50 transition-colors"
                  >
                    <span dir="rtl" className="quran-text font-scheherazade text-xl [unicode-bidi:isolate]">{choice}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {result && (
            <div className={cn('rounded-xl border p-3 space-y-2', result.passed ? 'border-primary/40 bg-primary/5' : 'border-destructive/40 bg-destructive/5')}>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className={result.passed ? 'border-primary text-primary' : 'border-destructive text-destructive'}>
                  {result.passed ? '✅ All blanks correct' : `${result.correct}/${result.total} correct`}
                </Badge>
                {!result.passed && <Button size="sm" variant="outline" onClick={retry}>Try again</Button>}
              </div>
              {!result.passed && (
                <p className="text-xs text-muted-foreground">Tap any red blank to pick another word, or try again from the start.</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {onPlayReference && <Button size="sm" variant="outline" onClick={onPlayReference}>▶ Play the reciter</Button>}
            {complete && <span className="text-xs text-muted-foreground ml-auto">{result?.passed ? 'Well done' : 'Review the blanks above before continuing'}</span>}
          </div>
          <p className="text-[10px] text-muted-foreground">Quran text reference: <a className="underline" href="https://tanzil.net" target="_blank" rel="noreferrer">Tanzil.net</a> (used verbatim).</p>
        </>
      )}
    </div>
  )
}
