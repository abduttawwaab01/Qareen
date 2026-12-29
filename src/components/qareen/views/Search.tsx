'use client'

// Search — Arabic-normalized + translation + reference search over the verified corpus.
import { useEffect, useState } from 'react'
import { useRouter } from '../router'
import { useApiData } from '../api'
import { Arabic, Spinner, EmptyState } from '../ui'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { quranDisplayAyahText } from '@/lib/arabic'

type Result = { surahId: number; ayahNumber: number; juz: number; page: number; uthmani: string; translation: string; transliteration: string }
type SearchResp = {
  query: string
  groups: { references: Result[]; ayat: Result[]; translations: Result[]; surahNames: { surahId: number; nameEnglish: string; nameArabic: string; nameTranslation: string; ayahCount: number; revelationType: string }[] }
  counts: Record<string, number>
}

const TOPICS = ['patience', 'mercy', 'prayer', 'charity', 'paradise', 'light', 'guidance', 'forgiveness']

export default function Search({ initialQuery }: { initialQuery?: string }) {
  const { navigate } = useRouter()
  const [q, setQ] = useState(initialQuery ?? '')
  const [active, setActive] = useState(initialQuery ?? '')
  const { data, loading } = useApiData<SearchResp>(active.length >= 2 ? `/quran/search?q=${encodeURIComponent(active)}` : null)

  useEffect(() => {
    const t = setTimeout(() => setActive(q.trim()), 350)
    return () => clearTimeout(t)
  }, [q])

  function go(s: number, a?: number) {
    navigate(`/quran/${s}`, a ? { ayah: a } : undefined)
  }

  const total = data ? data.counts.references + data.counts.ayat + data.counts.translations + data.counts.surahNames : 0

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32">
      <h1 className="text-xl font-semibold mb-1">Search the Qur&apos;an</h1>
      <p className="text-xs text-muted-foreground mb-4">Arabic search ignores diacritics · translations in English · references like “2:255”</p>
      <div className="flex gap-2 mb-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث… or search “mercy”, “2:255”, “Yasin”…" aria-label="Search query" autoFocus />
        <Button variant="outline" onClick={() => setActive(q.trim())}>Search</Button>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-6">
        {TOPICS.map((t) => (
          <button key={t} onClick={() => setQ(t)} className="text-xs rounded-full border px-3 py-1 hover:bg-muted">topic: {t}</button>
        ))}
      </div>

      {loading && <Spinner />}
      {data && total === 0 && active.length >= 2 && <EmptyState title={`No results for “${data.query}”`} hint="Check spelling, try the Arabic without diacritics, or search by a topic word." />}

      {data && data.groups.surahNames.length > 0 && (
        <Section title="Surahs">
          {data.groups.surahNames.map((s) => (
            <button key={s.surahId} onClick={() => go(s.surahId)} className="w-full text-left rounded-xl border p-3 hover:bg-muted/50 flex items-center justify-between">
              <div>
                <div className="font-medium text-sm">{s.surahId}. {s.nameEnglish}</div>
                <div className="text-xs text-muted-foreground">{s.nameTranslation} · {s.ayahCount} ayat · {s.revelationType}</div>
              </div>
              <span dir="rtl" className="font-scheherazade text-lg text-primary">{s.nameArabic}</span>
            </button>
          ))}
        </Section>
      )}

      {data && data.groups.references.length > 0 && (
        <Section title="Exact reference">
          {data.groups.references.map((r) => (
            <AyahRow key={`ref-${r.surahId}-${r.ayahNumber}`} r={r} onOpen={() => go(r.surahId, r.ayahNumber)} />
          ))}
        </Section>
      )}

      {data && data.groups.ayat.length > 0 && (
        <Section title={`Arabic matches (${data.counts.ayat})`}>
          {data.groups.ayat.slice(0, 15).map((r) => (
            <AyahRow key={`a-${r.surahId}-${r.ayahNumber}`} r={r} onOpen={() => go(r.surahId, r.ayahNumber)} />
          ))}
        </Section>
      )}

      {data && data.groups.translations.length > 0 && (
        <Section title={`Translation matches (${data.counts.translations})`}>
          {data.groups.translations.slice(0, 15).map((r) => (
            <AyahRow key={`t-${r.surahId}-${r.ayahNumber}`} r={r} onOpen={() => go(r.surahId, r.ayahNumber)} translationFirst />
          ))}
        </Section>
      )}

      {data && (
        <p className="text-[10px] text-muted-foreground mt-6">{data.counts.ayat + data.counts.translations > 30 ? 'Showing the first matches — refine your search to narrow down. ' : ''}Canonical stored text is never modified; normalization happens only in the search layer.</p>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="text-sm font-medium mb-2">{title}</div>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function AyahRow({ r, onOpen, translationFirst }: { r: Result; onOpen: () => void; translationFirst?: boolean }) {
  return (
    <Card className="rounded-2xl hover:shadow-sm cursor-pointer" onClick={onOpen}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <Badge variant="outline" className="text-[10px]">{r.surahId}:{r.ayahNumber} · Juz {r.juz}</Badge>
          <span className="text-xs text-primary">Open →</span>
        </div>
        {!translationFirst && <div className="text-right mb-2"><Arabic text={quranDisplayAyahText(r.uthmani, r.surahId, r.ayahNumber)} size={24} /></div>}
        <p className="text-xs text-muted-foreground leading-relaxed">{r.translation}</p>
        {translationFirst && <div className="text-right mt-2"><Arabic text={quranDisplayAyahText(r.uthmani, r.surahId, r.ayahNumber)} size={22} /></div>}
      </CardContent>
    </Card>
  )
}
