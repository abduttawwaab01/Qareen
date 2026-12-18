'use client'

// Tajweed Academy — 10 modules, lessons with verified examples, practice, assessments.
import { useMemo, useState } from 'react'
import { apiPost, useApiData } from '../api'
import { useSession, usePlayer } from '../store'
import { Arabic, Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type Lesson = {
  id: string; moduleKey: string; moduleTitle: string; orderIndex: number; title: string
  titleArabic?: string; summary: string; riwayah: string; reviewStatus: string
  content: {
    definition: string
    explanation: string
    examples: { arabic: string; reference: string; transliteration: string; note?: string }[]
    commonMistakes: string[]
    practice: string[]
    assessment: { question: string; options: string[]; correctIndex: number; explanation: string }[]
  }
}
type ModulesResp = { modules: { key: string; title: string; lessons: Lesson[] }[]; contentNotice: string }
type ProgressResp = { progress: { lessonKey: string; score: number }[] }

export default function Tajweed({ moduleKey, lessonIndex }: { moduleKey?: string; lessonIndex?: number }) {
  const { user } = useSession()
  const lessons = useApiData<ModulesResp>('/tajweed/lessons')
  const progress = useApiData<ProgressResp>(user ? '/tajweed/progress' : null)

  if (lessons.loading) return <Spinner />
  if (lessons.error || !lessons.data) return <div className="p-6 text-destructive text-sm">{lessons.error ?? 'Lessons unavailable'}</div>

  if (moduleKey && lessonIndex !== undefined) {
    const mod = lessons.data.modules.find((m) => m.key === moduleKey)
    const lesson = mod?.lessons[lessonIndex]
    if (lesson) return <LessonView lesson={lesson} all={lessons.data.modules} progress={progress.data?.progress ?? []} />
    return <EmptyState title="Lesson not found" />
  }

  const done = new Set((progress.data?.progress ?? []).map((p) => p.lessonKey))
  const total = lessons.data.modules.reduce((s, m) => s + m.lessons.length, 0)
  const completed = lessons.data.modules.reduce((s, m) => s + m.lessons.filter((l) => done.has(l.id)).length, 0)

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32">
      <h1 className="text-xl font-semibold">Tajweed Academy</h1>
      <p className="text-xs text-muted-foreground mb-2">Ten progressive modules · riwayah: Hafs &apos;an &apos;Asim</p>
      <div className="flex items-center gap-3 mb-4">
        <Progress value={(completed / Math.max(1, total)) * 100} className="h-1.5 flex-1" />
        <span className="text-xs text-muted-foreground">{completed}/{total}</span>
      </div>
      <div className="mb-4 rounded-xl border border-gold/40 bg-gold/10 p-3 text-xs text-gold-foreground">
        {lessons.data.contentNotice}
      </div>

      <div className="space-y-4">
        {lessons.data.modules.map((m) => {
          const mDone = m.lessons.filter((l) => done.has(l.id)).length
          return (
            <Card key={m.key} className="rounded-2xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="font-medium">{m.title}</div>
                  <Badge variant="outline" className="text-[10px]">{mDone}/{m.lessons.length}</Badge>
                </div>
                <div className="space-y-1.5">
                  {m.lessons.map((l, i) => {
                    const isDone = done.has(l.id)
                    return (
                      <a
                        key={l.id}
                        href={`#/tajweed/${m.key}/${i}`}
                        className={cn('flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm hover:bg-muted/50', isDone && 'border-primary/40 bg-accent/40')}
                      >
                        <span className="min-w-0 truncate">
                          <span className="text-xs text-muted-foreground mr-1.5">{i + 1}.</span>
                          {l.title}
                        </span>
                        <span className="shrink-0 text-xs">{isDone ? <Badge className="bg-primary text-primary-foreground text-[10px]">✓ done</Badge> : <span className="text-muted-foreground">Begin →</span>}</span>
                      </a>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

function LessonView({ lesson, all, progress }: { lesson: Lesson; all: ModulesResp['modules']; progress: { lessonKey: string; score: number }[] }) {
  const player = usePlayer()
  const { user } = useSession()
  const [answers, setAnswers] = useState<number[]>(Array(lesson.content.assessment.length).fill(-1))
  const [graded, setGraded] = useState(false)
  const done = useMemo(() => progress.some((p) => p.lessonKey === lesson.id), [progress, lesson.id])

  const score = answers.filter((a, i) => a === lesson.content.assessment[i]?.correctIndex).length
  const flat = all.flatMap((m) => m.lessons.map((l, i) => ({ m: m.key, i })))
  const myPos = flat.findIndex((f) => f.m === lesson.moduleKey && all.find((m) => m.key === f.m)!.lessons[f.i].id === lesson.id)
  const nextRef = flat[myPos + 1]

  async function submit() {
    setGraded(true)
    if (user) {
      try {
        await apiPost('/tajweed/progress', { lessonKey: lesson.id, score })
        toast.success(`Lesson recorded — ${score}/${lesson.content.assessment.length}`)
      } catch {
        toast.error('Could not save progress')
      }
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32">
      <a href={`#/tajweed`} className="text-xs text-primary">← Tajweed Academy</a>
      <h1 className="text-xl font-semibold mt-2">{lesson.title}</h1>
      {lesson.titleArabic && <div dir="rtl" className="font-scheherazade text-lg text-primary">{lesson.titleArabic}</div>}
      <div className="flex flex-wrap gap-1.5 mt-2 mb-4">
        <Badge variant="outline" className="text-[10px]">{lesson.moduleTitle}</Badge>
        <Badge variant="outline" className="text-[10px]">Riwayah: {lesson.riwayah}</Badge>
        <Badge variant="outline" className="text-[10px] border-gold/60 text-gold">
          {lesson.reviewStatus === 'reviewed_scholarly' ? 'Scholar-reviewed' : 'Awaiting scholarly review'}
        </Badge>
        {done && <Badge className="bg-primary text-primary-foreground text-[10px]">Completed</Badge>}
      </div>

      <Card className="rounded-2xl mb-4">
        <CardContent className="p-5 space-y-4 text-sm leading-relaxed">
          <div>
            <div className="font-medium text-primary mb-1">Definition</div>
            {lesson.content.definition}
          </div>
          <div>
            <div className="font-medium text-primary mb-1">Explanation</div>
            {lesson.content.explanation}
          </div>
        </CardContent>
      </Card>

      <div className="text-sm font-medium mb-2">Qur&apos;anic examples</div>
      <div className="space-y-3 mb-5">
        {lesson.content.examples.map((ex, i) => (
          <Card key={i} className="rounded-2xl">
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <Badge variant="outline" className="text-[10px]">{ex.reference}</Badge>
                <Button size="sm" variant="outline" onClick={() => {
                  const [s, a] = ex.reference.split(':').map(Number)
                  if (s && a) player.playTracks([{ surahId: s, ayahNumber: a, label: `Ayah ${s}:${a}` }], 0)
                }}>▶ Listen</Button>
              </div>
              <div className="text-right"><Arabic text={ex.arabic} size={28} /></div>
              <p className="text-xs italic text-muted-foreground mt-2">{ex.transliteration}</p>
              {ex.note && <p className="text-xs mt-1.5 bg-accent/50 rounded-lg p-2">{ex.note}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="rounded-2xl mb-4">
        <CardContent className="p-5 space-y-3 text-sm">
          <div className="font-medium text-primary">Common mistakes</div>
          <ul className="space-y-1.5 list-disc pl-5">
            {lesson.content.commonMistakes.map((m, i) => <li key={i}>{m}</li>)}
          </ul>
          <div className="font-medium text-primary pt-2">Practice</div>
          <ol className="space-y-1.5 list-decimal pl-5">
            {lesson.content.practice.map((p, i) => <li key={i}>{p}</li>)}
          </ol>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="p-5 space-y-5">
          <div className="font-medium text-primary">Short assessment</div>
          {lesson.content.assessment.map((a, qi) => (
            <div key={qi} className="space-y-2">
              <div className="text-sm font-medium">{qi + 1}. {a.question}</div>
              <div className="grid gap-2">
                {a.options.map((opt, oi) => {
                  const selected = answers[qi] === oi
                  const reveal = graded
                  const isCorrect = oi === a.correctIndex
                  return (
                    <button
                      key={oi}
                      onClick={() => !graded && setAnswers(answers.map((v, k) => (k === qi ? oi : v)))}
                      className={cn(
                        'rounded-xl border p-3 text-sm text-left transition-colors',
                        reveal && isCorrect && 'border-primary bg-accent',
                        reveal && selected && !isCorrect && 'border-destructive/60',
                        !reveal && selected && 'border-primary',
                        !reveal && !selected && 'hover:bg-muted/50',
                      )}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>
              {graded && <p className="text-xs text-muted-foreground">{a.explanation}</p>}
            </div>
          ))}
          {!graded ? (
            <Button className="w-full" disabled={answers.some((a) => a < 0)} onClick={submit}>Submit assessment</Button>
          ) : (
            <div className="text-center space-y-3">
              <div className="text-lg font-semibold text-primary">{score} / {lesson.content.assessment.length}</div>
              <p className="text-xs text-muted-foreground">
                {score === lesson.content.assessment.length ? 'Wonderful understanding.' : 'Review the explanations above — rereading the examples helps a great deal.'}
              </p>
              {nextRef ? (
                <Button asChild><a href={`#/tajweed/${nextRef.m}/${nextRef.i}`}>Next lesson →</a></Button>
              ) : (
                <Button asChild><a href="#/tajweed">Back to academy</a></Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
