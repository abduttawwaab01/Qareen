'use client'

// Quiz — selection + runner + results. All answers derive from the verified corpus.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from '../router'
import { apiPost, useApiData } from '../api'
import { useSession, usePlayer, audioUrlFor, type Prefs } from '../store'
import { Arabic, Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import type { ReciteScore } from '@/lib/recite-check'
import { ReciteCheck } from '../ReciteCheck'

type Question = {
  id: string
  kind: string
  surahId: number
  ayahNumber: number
  prompt: Record<string, unknown>
  choices: string[]
  correctIndex: number
  correctOrder?: number[]
  hint: string
  explanation: string
  audioRef?: { surahId: number; ayahNumber: number }
}
type GenResponse = { questions: Question[]; count: number; source?: string; note?: string; guest: boolean }

const KINDS = [
  { key: 'mixed', label: 'Mixed practice', desc: 'A gentle blend of everything' },
  { key: 'completeAyah', label: 'Complete the ayah', desc: 'Choose how the verse continues' },
  { key: 'nextWord', label: 'Choose the next word', desc: 'From the verified text' },
  { key: 'nextAyah', label: 'Choose the next ayah', desc: 'Sequence recall' },
  { key: 'previousAyah', label: 'Choose the previous ayah', desc: 'Backward recall' },
  { key: 'missingWord', label: 'Missing word', desc: 'Fill the blank' },
  { key: 'arrangeWords', label: 'Arrange the words', desc: 'Restore the word order (an exercise, not the muṣḥaf)' },
  { key: 'arrangeAyat', label: 'Arrange the ayat', desc: 'Restore the verse order' },
  { key: 'identifySurah', label: 'Identify the surah', desc: 'Where does this verse live?' },
  { key: 'identifyJuz', label: 'Identify the juz’', desc: 'Which part of 30?' },
  { key: 'listening', label: 'Listening quiz', desc: 'Hear it, then choose what follows' },
  { key: 'reciteAyah', label: 'Spoken recitation check', desc: 'Recite aloud — every word flagged until tally ✅' },
  { key: 'tajweed', label: 'Tajweed challenge', desc: 'Name the rule in the example' },
  { key: 'translationMatch', label: 'Translation quiz', desc: 'Match meaning (Saheeh Int’l)' },
  { key: 'dailyReview', label: 'Daily review challenge', desc: 'From your own hifz passages' },
]

type QuizConfig = { kind: string; scope: string; difficulty: string; count: number; ayah?: number }

function scopeFromPrefs(prefs: Prefs): string {
  if (prefs.quizScope === 'surah') return `surah:${prefs.quizSurah}`
  if (prefs.quizScope === 'juz') return `juz:${prefs.quizJuz}`
  if (prefs.quizScope === 'custom') return `range:${prefs.quizFromSurah}:${prefs.quizToSurah}`
  return prefs.quizScope
}

function configFromPrefs(prefs: Prefs, initial?: { type?: string; scope?: string; ayah?: string }): QuizConfig {
  return {
    kind: initial?.type ?? 'mixed',
    scope: initial?.scope ?? scopeFromPrefs(prefs),
    difficulty: prefs.quizDifficulty,
    count: prefs.quizLength,
    ...(initial?.ayah ? { ayah: Number(initial.ayah) } : {}),
  }
}

function scopeMode(scope: string): string {
  if (scope.startsWith('surah:')) return 'surah'
  if (scope.startsWith('juz:')) return 'juz'
  if (scope.startsWith('range:')) return 'custom'
  return scope
}

function resolveScope(scope: string, currentSurahId: number | null, fallbackSurah: number): string {
  if (scope === 'auto') return `surah:${currentSurahId ?? fallbackSurah}`
  if (scope.startsWith('range:')) {
    const [, fromRaw, toRaw] = scope.split(':')
    const from = Math.min(114, Math.max(1, Number(fromRaw) || 1))
    const to = Math.min(114, Math.max(from, Number(toRaw) || from))
    return `range:${from}:${to}`
  }
  return scope
}

function prefsPatchFromConfig(config: QuizConfig): Partial<Prefs> {
  const mode = scopeMode(config.scope)
  const patch: Partial<Prefs> = {
    quizDifficulty: config.difficulty as Prefs['quizDifficulty'],
    quizLength: config.count,
  }
  if (mode === 'surah') {
    patch.quizScope = 'surah'
    patch.quizSurah = Number(config.scope.slice(6)) || 1
  } else if (mode === 'juz') {
    patch.quizScope = 'juz'
    patch.quizJuz = Number(config.scope.slice(4)) || 30
  } else if (mode === 'custom') {
    const [, fromRaw, toRaw] = config.scope.split(':')
    const from = Number(fromRaw) || 1
    patch.quizScope = 'custom'
    patch.quizFromSurah = from
    patch.quizToSurah = Math.max(from, Number(toRaw) || from)
  } else {
    patch.quizScope = mode as Prefs['quizScope']
  }
  return patch
}

export default function Quiz({ initialType, initialScope, initialAyah }: { initialType?: string; initialScope?: string; initialAyah?: string }) {
  const { user, prefs, savePrefs } = useSession()
  const { navigate } = useRouter()
  const [config, setConfig] = useState<QuizConfig>(() => configFromPrefs(prefs, { type: initialType, scope: initialScope, ayah: initialAyah }))
  const configured = useRef(false)
  const [session, setSession] = useState<GenResponse | null>(null)
  const [starting, setStarting] = useState(false)
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; ayahCount: number }[] }>('/quran/surahs')
  const current = useApiData<{ surahId: number | null; source: string }>(user ? '/hifz/current' : null)

  useEffect(() => {
    if (configured.current) return
    configured.current = true
    setConfig(configFromPrefs(prefs, { type: initialType, scope: initialScope, ayah: initialAyah }))
  }, [prefs, initialType, initialScope, initialAyah])

  const scopeValue = useMemo(() => config.scope, [config.scope])
  const effectiveScope = useMemo(
    () => resolveScope(scopeValue, current.data?.surahId ?? null, prefs.quizSurah),
    [scopeValue, current.data?.surahId, prefs.quizSurah],
  )
  const followingSurah = scopeValue === 'auto' ? (current.data?.surahId ?? prefs.quizSurah) : null

  function start() {
    if ((config.kind === 'dailyReview' || config.scope === 'review') && !user) {
      toast('Sign in to review your own memorization', { description: 'Guests can still enjoy sample quizzes from short surahs.' })
      navigate('/auth/signin')
      return
    }
    if (user) void savePrefs(prefsPatchFromConfig(config)).catch(() => {})
    setStarting(true)
    apiPost<GenResponse>('/quiz/generate', { ...config, scope: effectiveScope })
      .then((res) => {
        if (!res.questions.length) {
          setSession(null)
          toast(res.note ?? 'Not enough material in this scope — try a wider scope.')
        } else {
          setSession(res)
          if (res.note) toast(res.note)
        }
      })
      .catch((e) => {
        toast.error(e.message)
      })
      .finally(() => setStarting(false))
  }

  if (starting) return <Spinner />
  if (session) {
    return <QuizRun session={session} config={config} onExit={() => setSession(null)} />
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32">
      <h1 className="text-xl font-semibold">🧠 Interactive Qur&apos;an quizzes</h1>
      <p className="text-xs text-muted-foreground mb-5">
        Every question and option is generated from the verified Uthmani text — never invented. {!user && 'Guests try a 5-question sample from short surahs.'}
      </p>

      <Card className="rounded-2xl mb-4">
        <CardContent className="p-4 space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Difficulty</Label>
              <Select value={config.difficulty} onValueChange={(v) => setConfig({ ...config, difficulty: v })}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="beginner">Beginner</SelectItem>
                  <SelectItem value="intermediate">Intermediate</SelectItem>
                  <SelectItem value="advanced">Advanced</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Scope</Label>
              <Select
                value={scopeMode(scopeValue)}
                onValueChange={(v) => setConfig({
                  ...config,
                  scope: v === 'surah'
                    ? `surah:${current.data?.surahId ?? prefs.quizSurah}`
                    : v === 'juz'
                      ? `juz:${prefs.quizJuz}`
                      : v === 'custom'
                        ? `range:${prefs.quizFromSurah}:${prefs.quizToSurah}`
                        : v,
                })}
              >
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Follow my memorization</SelectItem>
                  <SelectItem value="all">Whole Qur&apos;an</SelectItem>
                  <SelectItem value="surah">One surah…</SelectItem>
                  <SelectItem value="juz">One juz…</SelectItem>
                  <SelectItem value="custom">Surah range…</SelectItem>
                  <SelectItem value="review">My hifz passages</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {scopeValue.startsWith('surah:') && (
              <div>
                <Label className="text-xs">Surah</Label>
                <Select value={scopeValue.slice(6)} onValueChange={(v) => setConfig({ ...config, scope: `surah:${v}` })}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-56">
                    {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {scopeValue.startsWith('juz:') && (
              <div>
                <Label className="text-xs">Juz</Label>
                <Select value={scopeValue.slice(4)} onValueChange={(v) => setConfig({ ...config, scope: `juz:${v}` })}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-56">
                    {Array.from({ length: 30 }, (_, i) => <SelectItem key={i + 1} value={String(i + 1)}>Juz {i + 1}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {scopeValue.startsWith('range:') && (() => {
              const [, fromRaw, toRaw] = scopeValue.split(':')
              const from = Number(fromRaw) || 1
              const to = Number(toRaw) || from
              return (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">From surah</Label>
                    <Select value={String(from)} onValueChange={(v) => setConfig({ ...config, scope: `range:${v}:${Math.max(Number(v), to)}` })}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-56">
                        {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs">To surah</Label>
                    <Select value={String(to)} onValueChange={(v) => setConfig({ ...config, scope: `range:${Math.min(from, Number(v))}:${v}` })}>
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-56">
                        {(surahs?.surahs ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )
            })()}
            <div>
              <Label className="text-xs">Questions · {config.count}</Label>
              <Slider className="mt-3" value={[config.count]} min={3} max={20} onValueChange={(v) => setConfig({ ...config, count: v[0] })} />
            </div>
          </div>
          {scopeValue === 'auto' && (
            <p className="text-[11px] text-primary mt-3">
              {current.data?.surahId
                ? `Following Surah ${current.data.surahId} — the surah of your active Hifz passage.`
                : `No active Hifz passage yet — using your saved Surah ${prefs.quizSurah}.`}
            </p>
          )}
          {!user && <p className="text-[11px] text-muted-foreground mt-2">Your saved quiz rules apply when you sign in; guests get a 5-question sample.</p>}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {KINDS.map((k) => (
          <button
            key={k.key}
            onClick={() => setConfig({ ...config, kind: k.key })}
            className={cn('text-left rounded-2xl border p-4 transition-colors', config.kind === k.key ? 'border-primary bg-accent' : 'border-border hover:bg-muted/50')}
          >
            <div className="font-medium text-sm">{k.label}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{k.desc}</div>
          </button>
        ))}
      </div>

      <Button size="lg" className="w-full mt-5" onClick={start}>
        Begin {KINDS.find((k) => k.key === config.kind)?.label.toLowerCase()}
      </Button>
    </div>
  )
}

function QuizRun({ session, config, onExit }: { session: GenResponse; config: { kind: string; scope: string; difficulty: string }; onExit: () => void }) {
  const { user } = useSession()
  const player = usePlayer()
  const [idx, setIdx] = useState(0)
  const [answered, setAnswered] = useState<null | { correct: boolean }>(null)
  const [built, setBuilt] = useState<number[]>([])
  const [hintShown, setHintShown] = useState(false)
  const [results, setResults] = useState<{ total: number; correct: number; accuracy: number; encouragement: string; attemptId: string } | null>(null)
  const [logs, setLogs] = useState<Record<string, unknown>[]>([])
  const [reciteScore, setReciteScore] = useState<ReciteScore | null>(null)
  const startedAt = useRef(Date.now())
  const q = session.questions[idx]

  useEffect(() => {
    setAnswered(null); setBuilt([]); setHintShown(false); setReciteScore(null)
  }, [idx])

  function logAnswer(correct: boolean, answer: number | number[], responseMs: number) {
    const entry: Record<string, unknown> = {
      kind: q.kind, surahId: q.surahId, ayahNumber: q.ayahNumber,
      correctIndex: q.correctIndex, correctOrder: q.correctOrder,
      userAnswer: typeof answer === 'number' ? answer : undefined,
      userOrder: Array.isArray(answer) ? answer : undefined,
      isCorrect: correct, responseMs, hintUsed: hintShown,
    }
    setLogs((l) => [...l, entry])
    setAnswered({ correct })
  }

  function choose(i: number) {
    if (answered) return
    const correct = i === q.correctIndex
    logAnswer(correct, i, Date.now() - startedAt.current + idx * 0)
  }

  function submitOrder() {
    if (answered || !q.correctOrder) return
    const correct = built.length === q.correctOrder.length && built.every((v, i) => v === q.correctOrder![i])
    logAnswer(correct, built, Date.now() - startedAt.current)
  }

  function logRecite(score: ReciteScore) {
    if (answered) return
    setReciteScore(score)
    setLogs((l) => [...l, {
      kind: q.kind, surahId: q.surahId, ayahNumber: q.ayahNumber,
      correctIndex: q.correctIndex, isCorrect: score.passed,
      responseMs: Date.now() - startedAt.current, hintUsed: hintShown,
      recite: {
        score: score.score, passed: score.passed, mistakes: score.mistakes,
        wrongCount: score.wrongCount, skippedCount: score.skippedCount,
        mode: score.mode, transcript: score.transcript.slice(0, 1000),
      },
    }])
    setAnswered({ correct: score.passed })
  }

  async function next() {
    if (idx < session.questions.length - 1) {
      setIdx(idx + 1)
    } else {
      // finish → save attempt (authed) → results
      if (user) {
        try {
          const res = await apiPost<{ attemptId: string; total: number; correct: number; accuracy: number; encouragement: string }>('/quiz/attempts', {
            kind: config.kind, scope: config.scope, difficulty: config.difficulty,
            durationMs: Date.now() - startedAt.current,
            questions: logs,
          })
          setResults(res)
        } catch {
          setResults(localSummary())
        }
      } else {
        setResults(localSummary())
      }
    }
  }

  function localSummary() {
    const correct = logs.filter((l) => l.isCorrect).length
    return { attemptId: '', total: logs.length, correct, accuracy: logs.length ? Math.round((correct / logs.length) * 1000) / 10 : 0, encouragement: '' }
  }

  if (results) {
    return (
      <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32">
        <Card className="rounded-2xl text-center">
          <CardContent className="p-8">
            <div className="text-5xl font-semibold text-primary">{results.accuracy}%</div>
            <p className="text-sm text-muted-foreground mt-1">{results.correct} of {results.total} correct</p>
            <p className="text-sm mt-4 leading-relaxed">{results.encouragement || 'Every attempt strengthens memory — and every answer below is from the verified text.'}</p>
            <div className="flex gap-2 justify-center mt-6">
              <Button onClick={onExit}>New quiz</Button>
              <Button variant="outline" onClick={() => { onExit() }}>Back to selection</Button>
            </div>
          </CardContent>
        </Card>
        <div className="mt-5 space-y-2">
          {logs.map((l, i) => {
            const correct = l.isCorrect as boolean
            return (
              <div key={i} className={cn('rounded-xl border p-3 text-sm', correct ? 'border-primary/40' : 'border-destructive/40')}>
                <div className="flex justify-between items-center">
                  <span className="font-medium">{KIND_LABEL[l.kind as string] ?? l.kind} {l.surahId ? `· ${l.surahId}:${l.ayahNumber}` : ''}</span>
                  <Badge variant="outline" className={correct ? 'text-primary border-primary/40' : 'text-destructive border-destructive/40'}>{correct ? 'Correct' : 'Review'}</Badge>
                </div>
                {!correct && <p className="text-xs text-muted-foreground mt-1">{session.questions[i]?.explanation}</p>}
              </div>
            )
          })}
        </div>
        {session.guest && (
          <p className="text-xs text-muted-foreground mt-5 text-center">Sign in to save quiz history and let practice adapt to your results.</p>
        )}
      </div>
    )
  }

  const isArrange = !!q.correctOrder
  const p = q.prompt as { question?: string; head?: string; text?: string; ref?: string; direction?: string; passage?: string[]; hideIdx?: number; source?: string; words?: string[] }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32">
      <div className="flex items-center justify-between mb-2">
        <Badge variant="outline">{KIND_LABEL[q.kind] ?? q.kind}</Badge>
        <span className="text-xs text-muted-foreground">{idx + 1} / {session.questions.length}{session.source ? ` · from ${session.source}` : ''}</span>
      </div>
      <Progress value={((idx + (answered ? 1 : 0)) / session.questions.length) * 100} className="h-1.5 mb-5" />

      <Card className="rounded-2xl">
        <CardContent className="p-5 space-y-5">
          {q.audioRef && (
            <Button variant="outline" size="sm" className="w-full" onClick={() => {
              const t = { surahId: q.audioRef!.surahId, ayahNumber: q.audioRef!.ayahNumber, label: `Ayah ${q.audioRef!.surahId}:${q.audioRef!.ayahNumber}` }
              player.playTracks([t], 0)
            }}>
              ▶ Play the recitation
            </Button>
          )}
          {p.passage && p.passage.length > 0 && (
            <div className="space-y-1.5 rounded-xl bg-muted/50 p-3">
              {p.passage.map((line, i) => <div key={i} className="text-right"><Arabic text={line} size={24} /></div>)}
            </div>
          )}
          {p.head && <div className="text-right"><Arabic text={p.head + ' …'} size={28} /></div>}
          {p.text && q.kind !== 'reciteAyah' && <div className="text-right"><Arabic text={p.text} size={28} /></div>}
          {p.question && <p className="text-sm font-medium">{p.question}</p>}
          {p.source && <Badge variant="outline" className="text-[10px]">{p.source}</Badge>}

          {q.kind === 'reciteAyah' && (
            <>
              <ReciteCheck
                words={Array.isArray(p.words) ? (p.words as string[]) : (typeof p.text === 'string' ? p.text.split(/\s+/).filter(Boolean) : [])}
                ayat={typeof p.text === 'string' && q.ayahNumber ? [{ number: q.ayahNumber, uthmani: p.text }] : undefined}
                label={`${q.surahId}:${q.ayahNumber}`}
                surahId={q.surahId}
                ayahNumber={q.ayahNumber}
                required
                onResult={(s) => { if (!s) { setReciteScore(null); return } if (s.passed) logRecite(s); else setReciteScore(s) }}
                onPlayReference={() => player.playTracks([{ surahId: q.surahId, ayahNumber: q.ayahNumber, label: `Ayah ${q.surahId}:${q.ayahNumber}` }], 0)}
              />
              {!answered && (
                <div className="space-y-1.5">
                  <Button className="w-full" variant="outline" disabled>
                    {reciteScore ? 'Get a full tally to continue' : 'Verify your recitation to continue'}
                  </Button>
                  {reciteScore && !reciteScore.passed && (
                    <button type="button" className="w-full text-center text-[11px] text-muted-foreground underline" onClick={() => logRecite(reciteScore)}>
                      Skip / mark this recitation as needing review
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {!isArrange && q.kind !== 'reciteAyah' && q.choices.map((choice, i) => {
            const isArabic = /[\u0600-\u06FF]/.test(choice)
            const revealed = !!answered
            const isCorrect = i === q.correctIndex
            return (
              <button
                key={i}
                disabled={revealed}
                onClick={() => choose(i)}
                className={cn(
                  'w-full rounded-xl border p-3 text-sm transition-colors text-left',
                  revealed && isCorrect && 'border-primary bg-accent',
                  revealed && !isCorrect && i === logs[logs.length - 1]?.userAnswer && 'border-destructive/60',
                  !revealed && 'hover:bg-muted/60',
                )}
              >
                {isArabic ? <span dir="rtl" className="quran-text font-scheherazade block text-right" style={{ fontSize: 24 }}>{choice}</span> : choice}
              </button>
            )
          })}

          {isArrange && (
            <>
              <div className="min-h-14 rounded-xl border border-dashed p-2 flex flex-wrap gap-1.5" dir="rtl" aria-label="Your arrangement">
                {built.map((ci, pos) => (
                  <button key={pos} disabled={!!answered} onClick={() => setBuilt(built.filter((_, k) => k !== pos))} className="rounded-lg bg-accent px-2.5 py-1.5">
                    <span dir="rtl" className="quran-text font-scheherazade">{q.choices[ci]}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5" dir="rtl">
                {q.choices.map((c, i) => (
                  <button key={i} disabled={!!answered || built.includes(i)} onClick={() => setBuilt([...built, i])} className="rounded-lg border px-2.5 py-1.5 hover:bg-muted disabled:opacity-30">
                    <span dir="rtl" className="quran-text font-scheherazade">{c}</span>
                  </button>
                ))}
              </div>
              {!answered && <Button className="w-full" disabled={built.length !== q.choices.length} onClick={submitOrder}>Check order</Button>}
            </>
          )}

          {hintShown && !answered && <p className="text-xs text-gold">💡 {q.hint}</p>}
          {!answered && !isArrange && q.kind !== 'reciteAyah' && (
            <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setHintShown(true)}>Show a gentle hint</Button>
          )}

          {answered && (
            <div className="space-y-3">
              <p className={cn('text-sm font-medium', answered.correct ? 'text-primary' : 'text-destructive')}>
                {answered.correct ? 'Correct — beautiful.' : 'Not quite — here is the verified answer:'}
              </p>
              {!answered.correct && (
                <div className="rounded-xl bg-muted/60 p-3 text-sm">
                  {isArrange ? (
                    <div className="flex flex-wrap gap-1.5" dir="rtl">
                      {q.correctOrder!.map((ci) => (
                        <span key={ci} className="rounded-lg bg-background px-2 py-1">
                          <span dir="rtl" className="quran-text font-scheherazade">{q.choices[ci]}</span>
                        </span>
                      ))}
                    </div>
                  ) : q.kind === 'reciteAyah' ? (
                    <span dir="rtl" className="quran-text font-scheherazade block text-right text-xl">{p.text}</span>
                  ) : (
                    <span dir="rtl" className="quran-text font-scheherazade block text-right text-xl">{q.choices[q.correctIndex]}</span>
                  )}
                </div>
              )}
              <p className="text-xs text-muted-foreground">{q.explanation}</p>
              <Button className="w-full" onClick={next}>{idx < session.questions.length - 1 ? 'Next question' : 'See results'}</Button>
            </div>
          )}
        </CardContent>
      </Card>
      <button onClick={() => (confirm('Leave this quiz? Your progress here will not be saved.') ? onExit() : undefined)} className="mt-4 text-xs text-muted-foreground underline">
        Leave quiz
      </button>
    </div>
  )
}

const KIND_LABEL: Record<string, string> = {
  completeAyah: 'Complete the ayah', nextWord: 'Next word', nextAyah: 'Next ayah', previousAyah: 'Previous ayah',
  continuePassage: 'Continue the passage', missingWord: 'Missing word', arrangeWords: 'Arrange words',
  arrangeAyat: 'Arrange ayat', identifySurah: 'Identify surah', identifyJuz: 'Identify juz', listening: 'Listening',
  tajweed: 'Tajweed challenge', translationMatch: 'Translation match', dailyReview: 'Daily review', reciteAyah: 'Spoken recitation', mixed: 'Mixed',
}
