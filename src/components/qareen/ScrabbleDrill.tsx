'use client'

// Scrabble — the verse's words are scrambled and the learner taps them, in
// order, into the arrangement area. Shared by the Hifz session and Quiz so the
// same interaction, correctness rule and result shape are used everywhere.

import { useEffect, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { hashText, scrambleWordOrder, type ScrabbleResult } from '@/lib/hifz-drills'

type ScrabbleDrillProps = {
  words: string[]
  /** Optional explicit word bank and answer order (Quiz uses its generated data). */
  choices?: string[]
  correctOrder?: number[]
  seedKey?: string
  onCheck?: (result: ScrabbleResult, order: number[]) => void
  onReset?: () => void
  allowRetry?: boolean
  disabled?: boolean
}

export function ScrabbleDrill({ words, choices: givenChoices, correctOrder: givenOrder, seedKey, onCheck, onReset, allowRetry = true, disabled = false }: ScrabbleDrillProps) {
  const wordsKey = words.join('\u0001')
  const puzzle = useMemo(() => {
    if (givenChoices && givenOrder) {
      return { choices: givenChoices, correctOrder: givenOrder }
    }
    const source = wordsKey ? wordsKey.split('\u0001') : []
    const { choices, correctOrder } = scrambleWordOrder(source.length, hashText(seedKey ?? source.join(' ')))
    return { choices: choices.map((i) => source[i] ?? ''), correctOrder }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordsKey, givenChoices, givenOrder, seedKey])

  const [built, setBuilt] = useState<number[]>([])
  const [answered, setAnswered] = useState(false)
  const [result, setResult] = useState<ScrabbleResult | null>(null)

  useEffect(() => {
    setBuilt([])
    setAnswered(false)
    setResult(null)
  }, [puzzle])

  const total = puzzle.choices.length
  const canCheck = !answered && !disabled && total > 0 && built.length === total

  function place(choiceIndex: number) {
    if (answered || disabled || built.includes(choiceIndex)) return
    setBuilt((prev) => [...prev, choiceIndex])
  }

  function remove(position: number) {
    if (answered || disabled) return
    setBuilt((prev) => prev.filter((_, i) => i !== position))
  }

  function check() {
    if (!canCheck) return
    let correct = 0
    puzzle.correctOrder.forEach((choiceIndex, position) => {
      if (built[position] === choiceIndex) correct += 1
    })
    const res: ScrabbleResult = { correct, total, passed: correct === total }
    setAnswered(true)
    setResult(res)
    onCheck?.(res, built)
  }

  function retry() {
    if (disabled) return
    setBuilt([])
    setAnswered(false)
    setResult(null)
    onReset?.()
  }

  if (total === 0) {
    return <p className="text-sm text-muted-foreground">This passage is too short for the Scrabble exercise.</p>
  }

  return (
    <div className="space-y-3" data-testid="scrabble-drill">
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-muted-foreground">Your arrangement</div>
        <div
          className={cn(
            'min-h-[4.25rem] rounded-2xl border-2 border-dashed p-2.5 flex flex-wrap gap-2 content-start',
            answered && result?.passed && 'border-primary/50 bg-primary/5',
            answered && result && !result.passed && 'border-destructive/50 bg-destructive/5',
          )}
          dir="rtl"
          aria-label="Your arrangement"
        >
          {built.length === 0 && (
            <span className="text-xs text-muted-foreground self-center px-1">Tap the scrambled words below in the correct order…</span>
          )}
          {built.map((choiceIndex, position) => {
            const isRight = answered && puzzle.correctOrder[position] === choiceIndex
            const isWrong = answered && !isRight
            return (
              <button
                key={`${choiceIndex}-${position}`}
                type="button"
                disabled={answered || disabled}
                onClick={() => remove(position)}
                aria-label={`Remove word ${position + 1} from the arrangement`}
                className={cn(
                  'rounded-xl border px-3 py-1.5 min-h-[38px] transition-colors',
                  !answered && 'bg-accent hover:bg-accent/70',
                  isRight && 'border-primary bg-primary/15 text-primary',
                  isWrong && 'border-destructive bg-destructive/15 text-destructive',
                  answered && 'cursor-default',
                )}
              >
                <span dir="rtl" className="quran-text font-scheherazade text-xl sm:text-2xl [unicode-bidi:isolate]">{puzzle.choices[choiceIndex]}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-muted-foreground">Scrambled words</div>
        <div className="flex flex-wrap gap-2" dir="rtl" aria-label="Scrambled word bank">
          {puzzle.choices.map((word, choiceIndex) => {
            const used = built.includes(choiceIndex)
            return (
              <button
                key={choiceIndex}
                type="button"
                disabled={answered || disabled || used}
                onClick={() => place(choiceIndex)}
                aria-label={used ? `${word} — already placed` : `Place ${word}`}
                className={cn(
                  'rounded-xl border px-3 py-1.5 min-h-[38px] transition-colors hover:bg-muted/60',
                  used ? 'opacity-30' : 'bg-background',
                  answered && 'cursor-default',
                )}
              >
                <span dir="rtl" className="quran-text font-scheherazade text-xl sm:text-2xl [unicode-bidi:isolate]">{word}</span>
              </button>
            )
          })}
        </div>
      </div>

      {!answered && (
        <Button className="w-full" disabled={!canCheck} onClick={check}>
          {built.length === total ? 'Check order' : `Place all words (${built.length}/${total})`}
        </Button>
      )}

      {answered && result && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={result.passed ? 'border-primary text-primary' : 'border-destructive text-destructive'}>
              {result.passed ? '✅ Correct order' : `${result.correct}/${result.total} words in the right place`}
            </Badge>
            {!result.passed && allowRetry && (
              <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={retry}>Try again</Button>
            )}
          </div>
          {!result.passed && (
            <div className="rounded-xl bg-muted/60 p-3">
              <div className="text-[11px] text-muted-foreground mb-1.5">Correct order</div>
              <div className="flex flex-wrap gap-1.5" dir="rtl">
                {puzzle.correctOrder.map((choiceIndex) => (
                  <span key={choiceIndex} className="rounded-lg bg-background px-2 py-1">
                    <span dir="rtl" className="quran-text font-scheherazade text-lg [unicode-bidi:isolate]">{puzzle.choices[choiceIndex]}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
