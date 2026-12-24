'use client'

// Markup-based tajweed rendering for the reader — covers all 6,236 ayat using
// the bundled Dar Al-Maarifah colour-mushaf markup (see src/lib/tajweed-markup.ts).
//
// Interaction model (as requested):
//  - a verse-level toggle (or the reader-wide preference) turns tajweed on for
//    that verse: every letter is coloured by the rule that governs it;
//  - the rules present in the verse are listed as chips under the text;
//  - every WORD is tappable and shows the rule(s) that govern that word —
//    tap a chip to read the full explanation of the rule.

import { useEffect, useMemo, useState, Fragment } from 'react'
import {
  parseTajweedMarkup, rulesInSegments, stripLeadingBismillah,
  TAJWEED_RULES, TAJWEED_RULE_LIST,
  type TajweedRule, type TajweedSegment, type TajweedRuleInfo,
} from '@/lib/tajweed-markup'
import { arabicFontClass } from './ui'
import { alignedTokens } from './wbw'
import { useSession } from './store'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// ─────────── surah markup loader (module-level cache) ───────────

const surahCache = new Map<number, Record<string, string>>()
const inflight = new Map<number, Promise<Record<string, string>>>()

export function useTajweedMarkup(surahId: number) {
  const [markup, setMarkup] = useState<Record<string, string> | null>(() => surahCache.get(surahId) ?? null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    const cached = surahCache.get(surahId)
    if (cached) {
      setMarkup(cached)
      setFailed(false)
      return
    }
    setMarkup(null)
    let p = inflight.get(surahId)
    if (!p) {
      p = fetch(`/app/data/tajweed-markup/${surahId}.json`)
        .then((r) => { if (!r.ok) throw new Error('markup unavailable'); return r.json() })
        .then((j: { ayat: Record<string, string> }) => {
          surahCache.set(surahId, j.ayat)
          return j.ayat
        })
      inflight.set(surahId, p)
      p.catch(() => inflight.delete(surahId))
    }
    p.then((m) => { if (alive) { setMarkup(m); setFailed(false) } }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [surahId])
  return { markup, failed }
}

// ─────────── per-ayah parsed segments (for chips rows) ───────────

const parsedCache = new Map<string, TajweedSegment[]>()

export function ayahSegments(
  markup: Record<string, string> | null,
  surahId: number,
  ayahNumber: number,
  bismillahSplit?: boolean,
): TajweedSegment[] | null {
  const raw = markup?.[String(ayahNumber)]
  if (!raw) return null
  const key = `${surahId}:${ayahNumber}:${bismillahSplit ? 1 : 0}`
  let segs = parsedCache.get(key)
  if (!segs) {
    segs = parseTajweedMarkup(raw)
    if (bismillahSplit) segs = stripLeadingBismillah(segs)
    parsedCache.set(key, segs)
  }
  return segs
}

// ─────────── word grouping ───────────

export type TajweedWord = { segs: TajweedSegment[]; rules: TajweedRule[] }

/** Group a parsed ayah into tappable words; whitespace stays between them. */
export function segmentsToWords(segs: TajweedSegment[]): TajweedWord[] {
  const words: TajweedWord[] = []
  let cur: TajweedSegment[] = []
  const flush = () => {
    if (cur.length) {
      const rules = rulesInSegments(cur).map((r) => r.rule)
      words.push({ segs: cur, rules })
      cur = []
    }
  }
  for (const s of segs) {
    if (!s.text) continue
    const parts = s.text.split(/(\s+)/)
    for (const part of parts) {
      if (!part) continue
      if (/^\s+$/.test(part)) flush()
      else cur.push({ text: part, rule: s.rule })
    }
  }
  flush()
  return words
}

// ─────────── coloured ayah text ───────────

/** Map tajweed-grouped words to their index in the verified WBW token arrays. */
export function mapWordsToWbwIndices(words: TajweedWord[], displayText: string): number[] {
  const hasArabic = (s: string) => /[\u0621-\u064A]/.test(s)
  const tokenIndices = alignedTokens(displayText)
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => hasArabic(t))
  let ordinal = 0
  return words.map((w) => {
    const wordText = w.segs.map((s) => s.text).join('')
    if (!hasArabic(wordText)) return -1
    const idx = tokenIndices[ordinal]?.i ?? -1
    ordinal++
    return idx
  })
}

// Every Arabic word on the page is tappable — with or without tajweed colouring —
// so the full word breakdown (tajweed, meaning, pronunciation, voice) is always
// one tap away, regardless of any translation/word-by-word display pref.
export function TajweedAyahText({
  markup, ayahNumber, bismillahSplit, fallbackText,
  interactive = true, onWordTap, className,
}: {
  markup: Record<string, string> | null
  ayahNumber: number
  bismillahSplit?: boolean
  fallbackText: string
  interactive?: boolean
  onWordTap?: (w: TajweedWord, index: number) => void
  className?: string
}) {
  const prefs = useSession((s) => s.prefs)
  const { words, wbwIndexFor } = useMemo(() => {
    const raw = markup?.[String(ayahNumber)]
    const words: TajweedWord[] = raw
      ? segmentsToWords(bismillahSplit ? stripLeadingBismillah(parseTajweedMarkup(raw)) : parseTajweedMarkup(raw))
      : alignedTokens(fallbackText).map((text) => ({
          segs: [{ text, rule: null }],
          rules: [] as TajweedRule[],
        }))
    // Pause marks are separate whitespace tokens in the Uthmani text but
    // attached to words in the tajweed markup, so match by Arabic-word order.
    const wbwIndexFor = mapWordsToWbwIndices(words, fallbackText)
    return { words, wbwIndexFor }
  }, [markup, ayahNumber, bismillahSplit, fallbackText])

  return (
    <span
      dir="rtl"
      className={cn('quran-text', arabicFontClass(prefs.arabicFont), className)}
      style={{ fontSize: prefs.arabicFontSize, lineHeight: `${prefs.arabicLineHeight}%` }}
    >
      {words.map((w, i) => {
        const rulesTitle = w.rules.length ? w.rules.map((r) => TAJWEED_RULES[r].name).join(', ') : undefined
        const wbwIndex = wbwIndexFor[i] ?? -1
        const tappable = interactive && !!onWordTap && wbwIndex >= 0
        const body = w.segs.map((s, j) =>
          s.rule ? (
            <span key={j} style={{ color: `var(--tj-${s.rule})` }}>{s.text}</span>
          ) : (
            <span key={j}>{s.text}</span>
          ),
        )
        return (
          <Fragment key={i}>
            {i > 0 && ' '}
            {tappable ? (
              <button
                type="button"
                onClick={() => onWordTap(w, wbwIndex)}
                title={rulesTitle ? `${rulesTitle} · tap for full word breakdown` : 'Tap for tajweed, meaning & word voice'}
                aria-label={`Word ${i + 1}: ${rulesTitle ? `${rulesTitle}. ` : ''}Show tajweed, meaning and pronunciation`}
                style={{ fontFamily: 'inherit', fontSize: 'inherit', lineHeight: 'inherit', fontWeight: 'inherit' }}
                className={cn('inline text-inherit cursor-pointer rounded-sm hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary', w.rules.length && 'taj-word')}
              >
                {body}
              </button>
            ) : (
              <span className={w.rules.length ? 'taj-word' : undefined} title={rulesTitle}>{body}</span>
            )}
          </Fragment>
        )
      })}
    </span>
  )
}

// ─────────── rule chips row (per-verse rule list) ───────────

export function RulesChipsRow({ segs, onPick, onLegend }: {
  segs: TajweedSegment[] | null
  onPick: (rule: TajweedRule) => void
  onLegend?: () => void
}) {
  const rules = useMemo(() => (segs ? rulesInSegments(segs) : []), [segs])
  if (!rules.length) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5" dir="ltr">
      <span className="text-[10px] uppercase tracking-wide text-gold mr-0.5">Rules here</span>
      {rules.map(({ rule, count }) => {
        const info = TAJWEED_RULES[rule]
        return (
          <button
            key={rule}
            onClick={() => onPick(rule)}
            className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-[11px] hover:bg-muted/70 transition-colors"
            aria-label={`${info.name} — ${count} occurrence${count > 1 ? 's' : ''} in this ayah`}
          >
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: `var(--tj-${rule})` }} />
            {info.name}
            <span className="text-muted-foreground">×{count}</span>
          </button>
        )
      })}
      {onLegend && (
        <button
          onClick={onLegend}
          className="rounded-full border border-dashed px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-muted/60 transition-colors"
        >
          All rules &amp; colours
        </button>
      )}
    </div>
  )
}

// ─────────── rule detail body (used inside sheets) ───────────

const FAMILY_LABEL: Record<TajweedRuleInfo['family'], string> = {
  silent: 'Not pronounced',
  madd: 'Elongation (madd)',
  nasal: 'Nasalisation',
  merge: 'Merging (idgham)',
  echo: 'Echoing',
}

export function TajweedRuleDetailBody({ rule, count }: { rule: TajweedRule; count?: number }) {
  const info = TAJWEED_RULES[rule]
  return (
    <div className="space-y-3 px-4 pb-8">
      <div className="flex items-center gap-2 flex-wrap">
        <span aria-hidden className="h-4 w-4 rounded-full border border-black/10" style={{ background: `var(--tj-${rule})` }} />
        <Badge variant="outline" className="text-[10px]">{FAMILY_LABEL[info.family]}</Badge>
        {typeof count === 'number' && <Badge variant="outline" className="text-[10px]">×{count} in this ayah</Badge>}
      </div>
      <div>
        <div className="font-medium">{info.name}</div>
        <div dir="rtl" className="text-lg mt-0.5" style={{ fontFamily: 'Scheherazade New, Amiri, serif' }}>{info.nameArabic}</div>
      </div>
      <p className="text-sm leading-relaxed">{info.detail}</p>
      <div className="rounded-xl border bg-muted/30 p-3">
        <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Example</div>
        <div dir="rtl" className="text-right text-xl" style={{ fontFamily: 'Scheherazade New, Amiri, serif' }}>{info.example}</div>
        <div className="text-xs text-muted-foreground mt-1">{info.exampleHint}</div>
      </div>
    </div>
  )
}

// ─────────── legend body (all 17 rules) ───────────

export function TajweedLegendBody({ onPick }: { onPick: (rule: TajweedRule) => void }) {
  const families: TajweedRuleInfo['family'][] = ['madd', 'nasal', 'merge', 'echo', 'silent']
  const familyTitle: Record<TajweedRuleInfo['family'], string> = {
    madd: 'Elongation — how long to hold the sound',
    nasal: 'Nasalisation — the ghunnah family',
    merge: 'Merging — letters flow into the next',
    echo: 'Echoing — a small bounce',
    silent: 'Written, but not pronounced',
  }
  return (
    <div className="space-y-5 px-4 pb-10">
      <p className="text-xs text-muted-foreground leading-relaxed">
        The colouring follows the printed colour mushaf convention (Hafs &apos;an &apos;Asim). Tap any rule to read
        how it sounds — and in the reader, tap any word to see which rules govern it.
      </p>
      {families.map((fam) => {
        const items = TAJWEED_RULE_LIST.filter((r) => r.family === fam)
        if (!items.length) return null
        return (
          <div key={fam}>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">{familyTitle[fam]}</div>
            <div className="space-y-1.5">
              {items.map((info) => (
                <button
                  key={info.code}
                  onClick={() => onPick(info.code)}
                  className="w-full flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left hover:bg-muted/50 transition-colors"
                >
                  <span aria-hidden className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full border border-black/10" style={{ background: `var(--tj-${info.code})` }} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{info.name} <span dir="rtl" className="font-normal text-muted-foreground">{info.nameArabic}</span></span>
                    <span className="block text-xs text-muted-foreground mt-0.5">{info.short}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      })}
      <p className="text-[10px] text-muted-foreground border-t pt-3">
        Source: Dar Al-Maarifah colour mushaf markup (alquran.cloud “quran-tajweed” edition), verified against every ayah of this app&apos;s corpus.
      </p>
    </div>
  )
}

// ─────────── word sheet body ───────────

export function TajweedWordBody({ word, onPick }: { word: TajweedWord; onPick: (rule: TajweedRule) => void }) {
  return (
    <div className="space-y-3 px-4 pb-8">
      <div dir="rtl" className="rounded-xl bg-accent/40 p-4 text-right">
        <span className="quran-text font-scheherazade" style={{ fontSize: 30 }}>
          {word.segs.map((s, i) => (
            <span key={i} style={s.rule ? { color: `var(--tj-${s.rule})` } : undefined}>{s.text}</span>
          ))}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">Tap a rule to learn exactly how to recite it:</p>
      <div className="space-y-1.5">
        {word.rules.map((r) => {
          const info = TAJWEED_RULES[r]
          return (
            <button key={r} onClick={() => onPick(r)} className="w-full flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left hover:bg-muted/50 transition-colors">
              <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: `var(--tj-${r})` }} />
              <span className="text-sm font-medium">{info.name}</span>
              <span className="ml-auto text-muted-foreground">›</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
