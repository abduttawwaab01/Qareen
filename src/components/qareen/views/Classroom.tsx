'use client'

// Teacher / Student / Parent dashboards — the classroom loop end to end:
//   teacher creates a class → students join with the invite code → assignments
//   are set → students memorize, record a take, and submit it → the teacher
//   listens, then returns a verdict with gentle written feedback → students ask
//   questions and receive class-wide notes. Progress summaries respect privacy:
//   memorization stats only, never private notes.
import { useEffect, useRef, useState } from 'react'
import { useRouter } from '../router'
import { apiGet, apiPost, apiPatch, useApiData } from '../api'
import { useSession } from '../store'
import { Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { timeAgoShort } from '../uiHelpers'

// ─────────── shared types ───────────

type ClassRow = {
  id: string; name: string; description: string | null; inviteCode: string
  memberships: { id: string; status: string; student: { id: string; name: string | null; email: string } }[]
  assignments: { id: string; title: string; kind: string; surahId: number | null; fromAyah: number | null; toAyah: number | null; dueAt: string | null; progress: { studentId: string; status: string }[] }[]
}

type SubmissionRow = {
  id: string; classId: string; className?: string; teacher?: string
  assignment: { id: string; title: string; surahId: number | null; fromAyah: number | null; toAyah: number | null } | null
  student?: { id: string; name: string | null; email: string }
  status: string; verdict: string | null; feedback: string | null; note: string | null
  media: { kind: string; mimeType: string; sizeBytes: number }
  createdAt: string; reviewedAt: string | null
}

type MessageRow = {
  id: string; studentId: string | null; body: string; kind: string
  createdAt: string; authorId: string; author: string; authorRole: string; mine: boolean
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

// ─────────── Teacher dashboard ───────────

export function Teacher() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const { data, loading, error, refetch } = useApiData<{ classes: ClassRow[] }>(user && ['TEACHER', 'ADMIN'].includes(user.role) ? '/teacher/classes' : null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')

  if (!user) return <EmptyState icon="🎓" title="Sign in as a teacher" hint="Teacher accounts can create classes and assignments." />
  const allowed = ['TEACHER', 'ADMIN'].includes(user.role)
  if (!allowed) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-3">
        <EmptyState icon="🎓" title="Teacher dashboard" hint="Your account role is Learner. Create a teacher account to manage classrooms, or open My classes to join one with an invite code." />
        <JoinClass />
        <TeacherDirectory />
      </div>
    )
  }
  if (loading) return <Spinner />
  if (error) return <div className="p-6 text-destructive text-sm">{error}</div>

  async function create() {
    try {
      await apiPost('/teacher/classes', { name, description: desc })
      toast.success('Class created — share the invite code with students')
      setOpen(false); setName(''); setDesc('')
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Teacher dashboard</h1>
        <Button onClick={() => setOpen(true)}>New class</Button>
      </div>
      <p className="text-xs text-muted-foreground">
        The fruitful loop: set assignments → students record &amp; submit recitations → listen and reply with a verdict and kind feedback → students ask questions back. Everything lives in each classroom below.
      </p>
      {!data?.classes.length ? (
        <EmptyState title="No classes yet" hint="Create a class, then share its 6-character invite code." />
      ) : (
        data.classes.map((c) => (
          <Card key={c.id} className="rounded-2xl">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-xs text-muted-foreground">{c.memberships.length} student(s) · {c.assignments.length} assignment(s)</div>
                </div>
                <button className="rounded-lg border px-2.5 py-1.5 text-xs font-mono tracking-widest" onClick={() => { void navigator.clipboard.writeText(c.inviteCode); toast.success('Invite code copied') }} title="Copy invite code">
                  {c.inviteCode}
                </button>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate(`/teacher/class/${c.id}`)}>Open classroom →</Button>
            </CardContent>
          </Card>
        ))
      )}
      <JoinClass />
      <TeacherDirectory />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle className="text-base">New class</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekday Hifz Circle" className="mt-1.5" /></div>
            <div><Label>Description</Label><Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Optional" className="mt-1.5" /></div>
          </div>
          <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={name.trim().length < 2} onClick={create}>Create</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function JoinClass() {
  const { user, refreshPrefs } = useSession()
  const [code, setCode] = useState('')
  if (!user) return null
  return (
    <Card className="rounded-2xl border-dashed">
      <CardContent className="p-4 space-y-2">
        <div className="text-sm font-medium">Join a class</div>
        <div className="flex gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Invite code" className="font-mono uppercase" aria-label="Invite code" />
          <Button
            onClick={async () => {
              try {
                const r = await apiPost<{ class: { name: string } }>('/teacher/join', { code })
                toast.success(`Joined “${r.class.name}”`)
                setCode('')
                await refreshPrefs()
                window.location.hash = '#/my-classes'
              } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
            }}
            disabled={code.trim().length < 4}
          >
            Join
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ─────────── Teacher classroom detail ───────────

type ClassDetail = {
  class: ClassRow
  roster: { membershipId: string; student: { id: string; name: string | null; email: string }; status: string; passages: number; stablePassages: number; ayatCovered: number; quizAccuracy: number | null; quizCount: number; lastRead: { surahId: number; ayah: number } | null }[]
}

export function Classroom({ classId }: { classId: string }) {
  const { user } = useSession()
  const { data, loading, error, refetch } = useApiData<ClassDetail>(user && ['TEACHER', 'ADMIN'].includes(user.role) ? `/teacher/classes/${classId}` : null)
  const { data: surahs } = useApiData<{ surahs: { id: number; nameEnglish: string; ayahCount: number }[] }>('/quran/surahs')
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('MEMORIZE')
  const [surahId, setSurahId] = useState('67')
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('10')
  const [dueAt, setDueAt] = useState('')

  if (loading) return <Spinner />
  if (error || !data) return <div className="p-6 text-destructive text-sm">{error ?? 'Not found'}</div>

  async function assign() {
    try {
      await apiPost('/teacher/assignments', {
        classId, title, kind, surahId: Number(surahId), fromAyah: Number(from), toAyah: Number(to),
        dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
      })
      toast.success('Assignment created')
      setOpen(false); setTitle('')
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }

  const activeStudents = data.roster.filter((r) => r.status === 'active')

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32 space-y-4">
      <a href="#/teacher" className="text-xs text-primary">← Teacher dashboard</a>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{data.class.name}</h1>
        <Button onClick={() => setOpen(true)}>New assignment</Button>
      </div>

      <RecitationInbox classId={classId} onChanged={refetch} />

      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <div className="text-sm font-medium mb-3">Roster &amp; progress (memorization summaries only — notes stay private)</div>
          {data.roster.length === 0 ? (
            <p className="text-xs text-muted-foreground">Share the invite code {data.class.inviteCode} for students to join.</p>
          ) : (
            <div className="space-y-2">
              {data.roster.map((r) => (
                <div key={r.membershipId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm">
                  <div>
                    <div className="font-medium">{r.student.name ?? r.student.email}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.ayatCovered} ayat in hifz · {r.stablePassages} stable · accuracy {r.quizAccuracy != null ? `${Math.round(r.quizAccuracy)}%` : '—'}
                      {r.lastRead ? ` · last read ${r.lastRead.surahId}:${r.lastRead.ayah}` : ''}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px]">{r.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <div className="text-sm font-medium mb-3">Assignments</div>
          {data.class.assignments.length === 0 ? (
            <p className="text-xs text-muted-foreground">None yet.</p>
          ) : (
            <div className="space-y-2">
              {data.class.assignments.map((a) => (
                <div key={a.id} className="rounded-xl border px-3 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{a.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {a.kind} {a.surahId ? `· ${surahs?.surahs.find((s) => s.id === a.surahId)?.nameEnglish ?? a.surahId} ${a.fromAyah ?? ''}-${a.toAyah ?? ''}` : ''} {a.dueAt ? `· due ${new Date(a.dueAt).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px]">{a.progress.filter((p) => p.status === 'done').length}/{a.progress.length} done</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ClassMessages classId={classId} isTeacher students={activeStudents.map((s) => ({ id: s.student.id, name: s.student.name ?? s.student.email }))} />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle className="text-base">New assignment</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1.5" placeholder="e.g. Memorize Al-Mulk 1–10" /></div>
            <div>
              <Label>Kind</Label>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEMORIZE">Memorize</SelectItem>
                  <SelectItem value="READ">Read</SelectItem>
                  <SelectItem value="QUIZ">Quiz</SelectItem>
                  <SelectItem value="TAJWEED">Tajweed lesson</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Surah</Label><Select value={surahId} onValueChange={setSurahId}><SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger><SelectContent className="max-h-48">{surahs?.surahs.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.nameEnglish}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>From</Label><Input inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1.5" /></div>
              <div><Label>To</Label><Input inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1.5" /></div>
            </div>
            <div><Label>Due date (optional)</Label><Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="mt-1.5" /></div>
          </div>
          <DialogFooter><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={title.trim().length < 2} onClick={assign}>Create</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─────────── Teacher: recitation inbox ───────────

function RecitationInbox({ classId, onChanged }: { classId: string; onChanged: () => void }) {
  const { data, loading, refetch } = useApiData<{ submissions: SubmissionRow[] }>(`/teacher/submissions?classId=${classId}`)
  const [filter, setFilter] = useState<'PENDING' | 'REVIEWED' | 'all'>('PENDING')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [replyTo, setReplyTo] = useState<SubmissionRow | null>(null)
  const [feedback, setFeedback] = useState('')

  const subs = (data?.submissions ?? []).filter((s) => (filter === 'all' ? true : s.status === filter))
  const pendingCount = (data?.submissions ?? []).filter((s) => s.status === 'PENDING').length

  async function review(sub: SubmissionRow, verdict: 'APPROVED' | 'NEEDS_WORK', text: string) {
    setBusyId(sub.id)
    try {
      await apiPatch(`/teacher/submissions/${sub.id}`, { verdict, feedback: text })
      toast.success(verdict === 'APPROVED' ? 'Approved — the student will see your encouragement' : 'Returned with guidance — the student will see your feedback')
      setReplyTo(null); setFeedback('')
      refetch(); onChanged()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusyId(null) }
  }

  return (
    <Card className="rounded-2xl border-primary/30">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-medium">🎙 Recitation inbox {pendingCount > 0 && <Badge className="bg-primary text-primary-foreground text-[10px] ml-1">{pendingCount} to review</Badge>}</div>
          <div className="flex items-center gap-1.5">
            {(['PENDING', 'REVIEWED', 'all'] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={cn('rounded-full px-2.5 py-1 text-[11px] border', filter === f ? 'bg-primary text-primary-foreground border-primary' : 'text-muted-foreground hover:bg-muted/60')}>
                {f === 'PENDING' ? 'To review' : f === 'REVIEWED' ? 'Reviewed' : 'All'}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">Listen to each take, then answer with a verdict and brief, kind feedback — “and speak to people kindly” (2:83).</p>

        {loading && !data ? (
          <Spinner />
        ) : subs.length === 0 ? (
          <p className="text-xs text-muted-foreground">{filter === 'PENDING' ? 'No takes waiting — well done.' : 'No submissions here yet.'}</p>
        ) : (
          <div className="space-y-2">
            {subs.map((s) => (
              <div key={s.id} className="rounded-xl border px-3 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="font-medium">{s.student?.name ?? s.student?.email ?? 'Student'}</span>
                  {s.assignment && <Badge variant="outline" className="text-[10px]">{s.assignment.title}</Badge>}
                  {s.status === 'PENDING' ? (
                    <Badge variant="outline" className="text-[10px] border-gold/50 text-gold-foreground">awaiting review</Badge>
                  ) : (
                    <Badge variant="outline" className={cn('text-[10px]', s.verdict === 'APPROVED' ? 'border-primary/50 text-primary' : 'border-gold/50 text-gold-foreground')}>
                      {s.verdict === 'APPROVED' ? '✓ approved' : '↩ returned'}
                    </Badge>
                  )}
                  <span className="text-[11px] text-muted-foreground ml-auto">{timeAgoShort(s.createdAt)} · {fmtSize(s.media.sizeBytes)}</span>
                </div>
                {s.note && <p className="text-xs text-muted-foreground">Student note: {s.note}</p>}
                <div className="flex flex-wrap items-center gap-2">
                  <audio controls preload="none" src={`/api/teacher/submissions/${s.id}/media`} className="h-9 flex-1 min-w-48" />
                  {s.status === 'PENDING' ? (
                    <>
                      <Button size="sm" className="h-8" disabled={busyId === s.id} onClick={() => review(s, 'APPROVED', '')}>✓ Approve</Button>
                      <Button size="sm" variant="outline" className="h-8" disabled={busyId === s.id} onClick={() => { setReplyTo(s); setFeedback('') }}>↩ Return with feedback…</Button>
                    </>
                  ) : (
                    s.feedback && <p className="text-xs text-muted-foreground italic">“{s.feedback}”</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={!!replyTo} onOpenChange={(v) => !v && setReplyTo(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle className="text-base">Return with guidance</DialogTitle>
            <DialogDescription className="text-xs">Brief, kind, and specific helps most: what was beautiful, and the one thing to fix first.</DialogDescription>
          </DialogHeader>
          <Textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value.slice(0, 500))} placeholder="e.g. Masha Allah — fluent! Give the madd in ‘ilaaha’ its full 2 counts, then recite it back to me." aria-label="Feedback for the student" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReplyTo(null)}>Cancel</Button>
            <Button disabled={busyId !== null || feedback.trim().length < 2} onClick={() => replyTo && review(replyTo, 'NEEDS_WORK', feedback.trim())}>Send feedback</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

// ─────────── Class messages (teacher ⇄ students) ───────────

function ClassMessages({ classId, isTeacher, students }: { classId: string; isTeacher: boolean; students?: { id: string; name: string }[] }) {
  const { data, loading, refetch } = useApiData<{ messages: MessageRow[] }>(`/teacher/classes/${classId}/messages`)
  const [text, setText] = useState('')
  const [target, setTarget] = useState('class')
  const [busy, setBusy] = useState(false)

  async function send() {
    if (!text.trim()) return
    setBusy(true)
    try {
      await apiPost(`/teacher/classes/${classId}/messages`, {
        body: text.trim(),
        ...(isTeacher && target !== 'class' ? { studentId: target } : {}),
      })
      setText('')
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(false) }
  }

  const messages = data?.messages ?? []

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="text-sm font-medium">💬 Class messages</div>
        {isTeacher ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={target} onValueChange={setTarget}>
              <SelectTrigger className="w-56 h-8 text-xs" aria-label="Message target"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="class">Whole class (note)</SelectItem>
                {students?.map((s) => <SelectItem key={s.id} value={s.id}>To {s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-[10px] text-muted-foreground">Answer student questions in their thread.</span>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">Ask your teacher a question — only you two see it. Class-wide notes appear here too.</p>
        )}

        <div className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} placeholder={isTeacher ? (target === 'class' ? 'A short note for the whole class…' : 'A private note to this student…') : 'Ask your teacher…'} className="h-9 text-xs" aria-label="Message" />
          <Button size="sm" disabled={busy || !text.trim()} onClick={send}>{busy ? '…' : 'Send'}</Button>
        </div>

        {loading && !data ? (
          <Spinner />
        ) : messages.length === 0 ? (
          <p className="text-xs text-muted-foreground">No messages yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto scroll-elegant">
            {messages.map((m) => (
              <div key={m.id} className={cn('rounded-lg border px-3 py-2 text-xs', m.kind === 'question' ? 'border-primary/30 bg-primary/[0.04]' : '')}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-0.5">
                  <span className="font-medium">{m.author}</span>
                  {m.authorRole === 'TEACHER' && <Badge variant="outline" className="text-[9px]">Teacher</Badge>}
                  <Badge variant="outline" className="text-[9px]">{m.kind === 'question' ? 'question' : m.studentId ? 'private note' : 'class note'}</Badge>
                  <span className="text-[10px] text-muted-foreground ml-auto">{timeAgoShort(m.createdAt)}</span>
                </div>
                <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─────────── Student: my classes ───────────

export function StudentClasses() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const { data, loading, error, refetch } = useApiData<{ classes: { id: string; name: string; teacher: string; status: string; assignments: { id: string; title: string; kind: string; surahId: number | null; fromAyah: number | null; toAyah: number | null; dueAt: string | null; myStatus: string }[] }[] }>(user ? '/teacher/join' : null)
  const subs = useApiData<{ submissions: SubmissionRow[] }>(user ? '/teacher/submissions' : null)

  if (!user) return <EmptyState icon="🎒" title="Sign in to see your classes" hint="Join with an invite code from your teacher, then submit recitations right here." />
  if (loading) return <Spinner />
  if (error) return <div className="p-6 text-destructive text-sm">{error}</div>

  const classes = data?.classes ?? []
  const mySubs = subs.data?.submissions ?? []

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">My classes</h1>
      <p className="text-xs text-muted-foreground">
        Memorize your assignment, record your recitation, and send it to your teacher — feedback arrives here. Questions go straight to your teacher, privately.
      </p>

      {classes.length === 0 ? (
        <EmptyState title="No classes yet" hint="Ask your teacher for an invite code, or join below." />
      ) : (
        classes.map((c) => <StudentClassCard key={c.id} cls={c} onChanged={() => { refetch(); subs.refetch() }} submissions={mySubs.filter((s) => s.classId === c.id)} />)
      )}

      {classes.length > 0 && <JoinClass />}
      {classes.length === 0 && <JoinClass />}
      <TeacherDirectory compact />

      {mySubs.length > 0 && (
        <Card className="rounded-2xl">
          <CardContent className="p-4 space-y-2">
            <div className="text-sm font-medium">📣 Feedback received ({mySubs.filter((s) => s.status === 'REVIEWED').length})</div>
            {mySubs.filter((s) => s.status === 'REVIEWED').slice(0, 6).map((s) => (
              <div key={s.id} className="rounded-lg border px-3 py-2 text-xs space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={cn('text-[9px]', s.verdict === 'APPROVED' ? 'border-primary/50 text-primary' : 'border-gold/50 text-gold-foreground')}>
                    {s.verdict === 'APPROVED' ? '✓ approved' : '↩ returned with guidance'}
                  </Badge>
                  <span className="font-medium">{s.assignment?.title ?? s.className}</span>
                  <span className="text-[10px] text-muted-foreground ml-auto">{timeAgoShort(s.reviewedAt ?? s.createdAt)}</span>
                </div>
                {s.feedback && <p className="text-muted-foreground italic">“{s.feedback}”</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        <Button variant="outline" onClick={() => navigate('/hifz')}>🧠 Go memorize</Button>
        <Button variant="ghost" onClick={() => navigate('/recite')}>🎙 Recitation studio</Button>
      </div>
    </div>
  )
}

function StudentClassCard({
  cls,
  submissions,
  onChanged,
}: {
  cls: { id: string; name: string; teacher: string; status: string; assignments: { id: string; title: string; kind: string; surahId: number | null; fromAyah: number | null; toAyah: number | null; dueAt: string | null; myStatus: string }[] }
  submissions: SubmissionRow[]
  onChanged: () => void
}) {
  const [openSubmit, setOpenSubmit] = useState(false)
  const [showMessages, setShowMessages] = useState(false)

  async function setStatus(assignmentId: string, status: string) {
    try {
      await apiPatch('/teacher/join', { assignmentId, status })
      toast.success(status === 'done' ? 'Marked done — masha Allah' : 'Progress saved')
      onChanged()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-medium">{cls.name}</div>
            <div className="text-xs text-muted-foreground">Teacher: {cls.teacher}</div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setShowMessages((v) => !v)}>{showMessages ? 'Hide messages' : '💬 Messages'}</Button>
        </div>

        {cls.assignments.length === 0 ? (
          <p className="text-xs text-muted-foreground">No assignments yet — your teacher will set them soon.</p>
        ) : (
          <div className="space-y-2">
            {cls.assignments.map((a) => {
              const sent = submissions.some((s) => s.assignment?.id === a.id)
              return (
                <div key={a.id} className="rounded-xl border px-3 py-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-medium">{a.title}</div>
                      <div className="text-xs text-muted-foreground">{a.kind} {a.surahId ? `· ${a.surahId}:${a.fromAyah ?? ''}–${a.toAyah ?? ''}` : ''} {a.dueAt ? `· due ${new Date(a.dueAt).toLocaleDateString()}` : ''}</div>
                    </div>
                    <Badge variant="outline" className={cn('text-[10px]', a.myStatus === 'done' ? 'border-primary/50 text-primary' : '')}>{a.myStatus === 'done' ? 'done' : a.myStatus === 'in_progress' ? 'in progress' : 'pending'}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.myStatus !== 'done' && (
                      <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => setStatus(a.id, a.myStatus === 'pending' ? 'in_progress' : 'done')}>
                        {a.myStatus === 'pending' ? 'Mark in progress' : 'Mark done'}
                      </Button>
                    )}
                    <Button size="sm" className="h-7 text-[11px]" onClick={() => setOpenSubmit(true)}>🎙 Submit recitation{sent ? ' again' : ''}</Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {showMessages && <ClassMessages classId={cls.id} isTeacher={false} />}

        {openSubmit && (
          <SubmitRecitationDialog
            classId={cls.id}
            className={cls.name}
            assignments={cls.assignments.map((a) => ({ id: a.id, title: a.title }))}
            onClose={() => setOpenSubmit(false)}
            onDone={() => { setOpenSubmit(false); onChanged() }}
          />
        )}
      </CardContent>
    </Card>
  )
}

// ─────────── Student: submit a recitation take ───────────

function SubmitRecitationDialog({
  classId,
  className,
  assignments,
  onClose,
  onDone,
}: {
  classId: string
  className: string
  assignments: { id: string; title: string }[]
  onClose: () => void
  onDone: () => void
}) {
  const [assignmentId, setAssignmentId] = useState('none')
  const [note, setNote] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [recording, setRecording] = useState(false)
  const [secs, setSecs] = useState(0)
  const [busy, setBusy] = useState(false)
  const mrRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      streamRef.current?.getTracks().forEach((t) => t.stop())
      try { mrRef.current?.stop() } catch { /* already stopped */ }
    }
  }, [])

  useEffect(() => {
    if (!recording) {
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = null
      return
    }
    timerRef.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
    return () => { if (timerRef.current) window.clearInterval(timerRef.current) }
  }, [recording])

  async function startRec() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []
      const mr = new MediaRecorder(stream)
      mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data) }
      mr.onstop = () => {
        const b = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
        if (b.size > 0) setBlob(b)
        stream.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
      mrRef.current = mr
      setSecs(0)
      mr.start(250)
      setRecording(true)
    } catch {
      toast.error('Microphone permission is needed to record')
    }
  }

  function stopRec() {
    try { mrRef.current?.stop() } catch { /* ignore */ }
    setRecording(false)
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('audio/') && !f.type.startsWith('video/')) {
      toast.error('Please choose an audio or video file')
      return
    }
    if (f.size > 15 * 1024 * 1024) {
      toast.error('Recordings are limited to 15 MB')
      return
    }
    setBlob(f)
  }

  async function send() {
    if (!blob) return
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('classId', classId)
      if (assignmentId !== 'none') fd.append('assignmentId', assignmentId)
      if (note.trim()) fd.append('note', note.trim())
      fd.append('media', blob, 'recitation.webm')
      const res = await fetch('/api/teacher/submissions', { method: 'POST', body: fd, credentials: 'same-origin' })
      const out = await res.json().catch(() => ({}) as { ok?: boolean; error?: string })
      if (!res.ok || out.ok === false) throw new Error(out.error || 'Could not submit')
      toast.success('Submitted — your teacher will review it soon, in sha Allah')
      onDone()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not submit')
    } finally {
      setBusy(false)
    }
  }

  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base">Submit recitation — {className}</DialogTitle>
          <DialogDescription className="text-xs">Record a take right here (or upload one). Only your teacher sees it, and your kind feedback arrives in My classes.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {assignments.length > 0 && (
            <div>
              <Label>For assignment (optional)</Label>
              <Select value={assignmentId} onValueChange={setAssignmentId}>
                <SelectTrigger className="mt-1.5" aria-label="Assignment"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Free practice</SelectItem>
                  {assignments.map((a) => <SelectItem key={a.id} value={a.id}>{a.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="rounded-xl border bg-muted/30 p-3 space-y-2">
            {recording ? (
              <Button size="sm" variant="destructive" onClick={stopRec}>■ Stop ({timer})</Button>
            ) : (
              <>
                <Button size="sm" onClick={startRec}>● Record my recitation</Button>
                <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>📎 Upload a file</Button>
              </>
            )}
            <input ref={fileRef} type="file" accept="audio/*,video/*" className="hidden" onChange={onFile} aria-label="Upload recitation" />
            {recording && <p className="text-xs text-destructive">Recording… recite now, then stop.</p>}
            {blob && !recording && <audio controls src={URL.createObjectURL(blob)} className="w-full h-9" />}
            {blob && !recording && (
              <Button size="sm" variant="ghost" className="text-destructive h-7" onClick={() => setBlob(null)}>Discard take</Button>
            )}
          </div>

          <div>
            <Label>Note for your teacher (optional)</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder="e.g. I struggled with the madd on ayah 3" className="mt-1.5" aria-label="Note" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || !blob} onClick={send}>{busy ? 'Sending…' : 'Send to teacher'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─────────── Parent ───────────

type ParentData = {
  links: { id: string; childEmail: string; status: string; child: { name: string | null; email: string } | null }[]
  children: { linkId: string; child: { name: string | null; email: string } | null; passages: number; stable: number; quizAccuracy: number | null; recentActivity: { date: string; ayahRead: number; ayahMemorized: number; revisions: number }[] }[]
  simplificationNote?: string
}

export function ParentDashboard() {
  const { user } = useSession()
  const { data, loading, error, refetch } = useApiData<ParentData>(user && user.role === 'PARENT' ? '/parent/children' : null)
  const [email, setEmail] = useState('')

  if (!user) return <EmptyState icon="👪" title="Sign in as a parent" />
  if (user.role !== 'PARENT') {
    return (
      <div className="p-6 max-w-xl mx-auto text-center space-y-3">
        <EmptyState icon="👪" title="Parent dashboard" hint="Create your account with the Parent role to follow your child's learning summaries." />
        <JoinClass />
      </div>
    )
  }
  if (loading) return <Spinner />
  if (error) return <div className="p-6 text-destructive text-sm">{error}</div>

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <h1 className="text-xl font-semibold">Parent dashboard</h1>
      <Card className="rounded-2xl border-dashed">
        <CardContent className="p-4 space-y-2">
          <div className="text-sm font-medium">Link a child (their registered email)</div>
          <div className="flex gap-2">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="child@example.com" aria-label="Child email" />
            <Button
              onClick={async () => {
                try {
                  await apiPost('/parent/children', { childEmail: email })
                  toast.success('Child linked — consent recorded')
                  setEmail(''); refetch()
                } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
              }}
              disabled={!email.includes('@')}
            >
              Link
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">Age-appropriate summaries only: memorization counts and activity — never private notes or recordings.</p>
        </CardContent>
      </Card>

      {!data?.children.length ? (
        <EmptyState title="No children linked yet" />
      ) : (
        data.children.map((c) => (
          <Card key={c.linkId} className="rounded-2xl">
            <CardContent className="p-4 space-y-3">
              <div className="font-medium">{c.child?.name ?? c.child?.email}</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-muted/50 p-3"><div className="text-xl font-semibold text-primary">{c.passages}</div><div className="text-[10px] text-muted-foreground">passages</div></div>
                <div className="rounded-xl bg-muted/50 p-3"><div className="text-xl font-semibold text-primary">{c.stable}</div><div className="text-[10px] text-muted-foreground">stable</div></div>
                <div className="rounded-xl bg-muted/50 p-3"><div className="text-xl font-semibold text-primary">{c.quizAccuracy != null ? `${Math.round(c.quizAccuracy)}%` : '—'}</div><div className="text-[10px] text-muted-foreground">quiz accuracy</div></div>
              </div>
              <div className="flex gap-1">
                {c.recentActivity.slice(0, 7).map((a) => (
                  <div key={a.date} className="flex-1 text-center">
                    <div className={`h-8 rounded ${a.ayahRead + a.ayahMemorized > 0 ? 'bg-primary' : 'bg-muted'}`} title={`${a.date}: read ${a.ayahRead}, memorized ${a.ayahMemorized}`} />
                    <div className="text-[9px] text-muted-foreground mt-0.5">{new Date(a.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' })}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}

type TeacherDirItem = {
  id: string; name: string; bio: string; credentials: string; memberTier: string; joinedAt: string
  stats: { posts: number; likesReceived: number; commentsReceived: number; classes: number; assignments: number }
  reliabilityScore: number; rating: number
}

export function TeacherDirectory({ compact = false }: { compact?: boolean }) {
  const { data, loading, error } = useApiData<{ teachers: TeacherDirItem[] }>('/teachers')
  const [q, setQ] = useState('')
  const teachers = (data?.teachers || []).filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()) || t.bio.toLowerCase().includes(q.toLowerCase()) || t.credentials.toLowerCase().includes(q.toLowerCase()))
  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="text-sm font-medium">🎓 Find an approved teacher</div>
            <p className="text-xs text-muted-foreground mt-1">
              Browse verified/approved teachers. Ways to approach a teacher: view their profile and credentials, join their class with an invite code, attend their live class, or engage respectfully on their community posts/comments.
            </p>
          </div>
          <Badge variant="outline" className="text-[10px]">{teachers.length} teacher{teachers.length === 1 ? '' : 's'}</Badge>
        </div>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, bio, or credentials" aria-label="Search teachers" />
        {loading && <Spinner />}
        {error && <div className="text-xs text-destructive">{error}</div>}
        {!loading && !teachers.length && <EmptyState title="No approved teachers found" hint="When admins approve teacher accounts, they will appear here." />}
        <div className={cn('grid gap-3', compact ? '' : 'sm:grid-cols-2')}>
          {teachers.slice(0, compact ? 4 : 20).map((t) => (
            <div key={t.id} className="rounded-xl border p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-sm flex items-center gap-2 flex-wrap">
                    {t.name}
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[9px]">Approved teacher</Badge>
                    {t.memberTier === 'UPGRADED' && <Badge className="bg-sky-100 text-sky-800 border-sky-200 text-[9px]">Upgraded</Badge>}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">Joined {new Date(t.joinedAt).toLocaleDateString()}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold text-gold">★ {t.rating.toFixed(1)}</div>
                  <div className="text-[9px] text-muted-foreground">engagement rating</div>
                </div>
              </div>
              {t.credentials && <div className="text-xs"><span className="font-medium">Credentials:</span> {t.credentials}</div>}
              {t.bio && <p className="text-xs text-muted-foreground whitespace-pre-wrap">{t.bio}</p>}
              <div className="flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
                <span className="rounded-md bg-muted px-2 py-1">{t.stats.posts} posts</span>
                <span className="rounded-md bg-muted px-2 py-1">{t.stats.likesReceived} likes received</span>
                <span className="rounded-md bg-muted px-2 py-1">{t.stats.commentsReceived} comments received</span>
                <span className="rounded-md bg-muted px-2 py-1">{t.stats.classes} classes</span>
                <span className="rounded-md bg-muted px-2 py-1">{t.stats.assignments} assignments</span>
              </div>
              <div className="text-[10px] text-muted-foreground">How to approach: ask for their class invite code, join a live class they host, or reply/comment respectfully on their community posts.</div>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground">Rating is based on app engagement (posts, likes/comments received, classes, assignments) — not a scholarly certification. Credentials are provided by the teacher and reviewed by admins.</p>
      </CardContent>
    </Card>
  )
}
