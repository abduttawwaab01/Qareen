'use client'

// Admin console — user management, rich announcements with overlay designer,
// community moderation, content pipeline, lessons, and the audit trail. Admin-only by RBAC.
import { useState } from 'react'
import { apiGet, apiPost, apiPatch, apiDelete, useApiData, ApiError } from '../api'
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import { ADMIN_PHONE_DISPLAY, adminWhatsAppUrl } from '@/lib/contact'
import type { FeedPost } from './Community'

type AdminStats = {
  content: { surahs: number; ayat: number; texts: number; reciters: number; lessons: number; corpusIntegrity: boolean }
  users: { total: number; activeToday: number; byRole: { role: string; count: number }[] }
  learning: { plans: number; passages: number; attempts: number }
  community: { posts: number; likes: number; hidden: number; media: number }
  importJobs: { id: string; kind: string; source: string; status: string; startedAt: string; report: Record<string, unknown> }[]
  auditEntries: number
}
type LessonRow = { id: string; moduleKey: string; moduleTitle: string; orderIndex: number; title: string; reviewStatus: string; isPublished: boolean; riwayah: string }
type AuditRow = { id: string; actorEmail: string | null; action: string; entity: string; entityId: string | null; createdAt: string }
type UserRow = {
  id: string; email: string; name: string | null; role: string; isSuperAdmin: boolean; status: string; locale: string
  emailVerified: boolean; createdAt: string; lastSyncAt: string | null; xp: number; streak: number
  hifzPassages: number; classesJoined: number; classesTaught: number
}
type UsersPage = { total: number; page: number; pageSize: number; pages: number; users: UserRow[] }

const ROLES = ['GUEST', 'LEARNER', 'HIFZ_STUDENT', 'TEACHER', 'PARENT', 'ADMIN']

export function AdminPanel() {
  const { user } = useSession()
  const stats = useApiData<AdminStats>(user?.role === 'ADMIN' ? '/admin/stats' : null)
  const lessons = useApiData<{ lessons: LessonRow[] }>(user?.role === 'ADMIN' ? '/admin/lessons' : null)
  const audit = useApiData<{ logs: AuditRow[] }>(user?.role === 'ADMIN' ? '/admin/audit' : null)
  const [busy, setBusy] = useState(false)

  if (!user) return <EmptyState icon="🛡" title="Sign in as administrator" hint="Use the documented admin account (README)." />
  if (user.role !== 'ADMIN') return <EmptyState icon="🛡" title="Administrators only" hint="This area is restricted by role-based access control." />
  if (stats.loading || !stats.data) return <Spinner />

  async function validateAudio() {
    setBusy(true)
    try {
      const res = await apiPost<{ job: { status: string; report: { passed: number; failed: number } } }>('/admin/import', { kind: 'validate-audio' })
      toast.success(`Audio validation ${res.job.status}: ${res.job.report.passed} passed, ${res.job.report.failed} failed`)
      stats.refetch()
      audit.refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(false) }
  }

  async function toggleLesson(l: LessonRow) {
    try {
      await apiPatch('/admin/lessons', { id: l.id, isPublished: !l.isPublished })
      lessons.refetch()
      toast.success(`${l.title} ${l.isPublished ? 'unpublished' : 'published'} (audit-logged)`)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }

  async function setLessonReview(l: LessonRow, reviewStatus: string) {
    try {
      await apiPatch('/admin/lessons', { id: l.id, reviewStatus })
      lessons.refetch()
      toast.success(`Review status saved (audit-logged)`)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto pb-32 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Administration</h1>
        <Badge variant="outline" className="text-[10px]">Admin access</Badge>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <MiniStat label="Users" value={stats.data.users.total} />
        <MiniStat label="Active today" value={stats.data.users.activeToday} />
        <MiniStat label="Community posts" value={stats.data.community.posts} />
        <MiniStat label="Likes given" value={stats.data.community.likes} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <MiniStat label="Ayat (integrity ✓)" value={stats.data.content.corpusIntegrity ? stats.data.content.ayat : `${stats.data.content.ayat} !`} />
        <MiniStat label="Reciters" value={stats.data.content.reciters} />
        <MiniStat label="Lessons" value={stats.data.content.lessons} />
        <MiniStat label="Hidden posts" value={stats.data.community.hidden} />
      </div>

      <AnnouncementComposer onPosted={() => stats.refetch()} />

      <UserManager onAudit={() => audit.refetch()} me={user} isSuper={!!user.isSuperAdmin} />

      <ModerationBox stats={stats.data} />

      <Card className="rounded-2xl">
        <CardContent className="p-4 space-y-3">
          <div className="text-sm font-medium">Content pipeline</div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={validateAudio}>{busy ? 'Validating…' : 'Run audio validation job'}</Button>
            <Button size="sm" variant="outline" onClick={async () => { await apiPost('/admin/import', { kind: 'translation-import' }); toast('Drafted as awaiting approval — fetch from verified source before publishing'); stats.refetch() }}>Draft translation import</Button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto scroll-elegant">
            {stats.data.importJobs.map((j) => (
              <div key={j.id} className="text-xs rounded-lg border px-3 py-2 flex items-center justify-between">
                <span>{j.kind} · {j.source || 'manual'}</span>
                <Badge variant="outline" className="text-[10px]">{j.status}</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {lessons.data && (
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-3">Tajweed lessons ({lessons.data.lessons.length})</div>
            <div className="space-y-1.5 max-h-72 overflow-y-auto scroll-elegant">
              {lessons.data.lessons.map((l) => (
                <div key={l.id} className="flex items-center justify-between text-xs rounded-lg border px-3 py-2 gap-2">
                  <div className="min-w-0">
                    <span className="font-medium">{l.orderIndex}. {l.title}</span>
                    <span className="text-muted-foreground ml-2">{l.reviewStatus === 'reviewed_scholarly' ? 'reviewed' : 'awaiting review'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {l.reviewStatus !== 'reviewed_scholarly' && (
                      <button onClick={() => setLessonReview(l, 'reviewed_scholarly')} className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted/60" title="Mark as scholarly-reviewed">
                        mark reviewed
                      </button>
                    )}
                    <button onClick={() => toggleLesson(l)} className={`rounded-full border px-2 py-0.5 ${l.isPublished ? 'bg-primary text-primary-foreground border-primary' : 'text-muted-foreground'}`}>
                      {l.isPublished ? 'published' : 'draft'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {audit.data && (
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-3">Audit trail (latest {audit.data.logs.length})</div>
            <div className="space-y-1 max-h-56 overflow-y-auto scroll-elegant">
              {audit.data.logs.map((l) => (
                <div key={l.id} className="text-[11px] text-muted-foreground flex justify-between gap-2 border-b py-1">
                  <span><span className="text-foreground font-medium">{l.action}</span> {l.entity}{l.entityId ? `:${l.entityId.slice(0, 8)}` : ''} {l.actorEmail ? `· ${l.actorEmail}` : ''}</span>
                  <span>{new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <FeedbackBox />
    </div>
  )
}

// ─────────── feedback & improvements inbox ───────────

type FeedbackRow = {
  id: string
  kind: string
  topic: string
  message: string
  page: string | null
  appVersion: string | null
  status: string
  adminNote: string | null
  createdAt: string
  name: string | null
  email: string | null
  user?: { id: string; name: string | null; email: string; role: string } | null
}

const FB_KINDS: Record<string, string> = {
  idea: '💡 Idea', improvement: '⚙️ Improvement', bug: '🐞 Bug', praise: '💛 Praise', question: '❓ Question', other: '✉️ Other',
}
const FB_STATUSES = ['OPEN', 'IN_REVIEW', 'PLANNED', 'DONE', 'DECLINED']
const FB_STATUS_LABEL: Record<string, string> = {
  OPEN: 'Received', IN_REVIEW: 'Under review', PLANNED: 'Planned', DONE: 'Shipped', DECLINED: 'Not planned',
}

function FeedbackBox() {
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const inbox = useApiData<{ feedback: FeedbackRow[] }>(`/feedback${statusFilter === 'ALL' ? '' : `?status=${statusFilter}`}`)
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')

  async function setStatus(id: string, status: string) {
    try {
      await apiPatch(`/feedback/${id}`, { status })
      toast.success(`Marked as ${FB_STATUS_LABEL[status] ?? status}`)
      inbox.refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    }
  }

  async function saveNote(id: string) {
    try {
      await apiPatch(`/feedback/${id}`, { adminNote: noteDraft })
      toast.success('Note saved — the member sees it on their submission')
      setNoteFor(null)
      inbox.refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed')
    }
  }

  const items = inbox.data?.feedback ?? []
  const openCount = items.filter((f) => f.status === 'OPEN').length

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium">
            Feedback inbox {openCount > 0 ? <Badge className="bg-[var(--gold-solid)] text-white text-[10px] ml-1">{openCount} new</Badge> : null}
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 h-8 text-xs" aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All</SelectItem>
              {FB_STATUSES.map((s) => <SelectItem key={s} value={s}>{FB_STATUS_LABEL[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {inbox.loading && !inbox.data ? (
          <Spinner />
        ) : inbox.error ? (
          <p className="text-xs text-destructive">{inbox.error}</p>
        ) : items.length === 0 ? (
          <p className="text-xs text-muted-foreground">No feedback in this bucket yet. Members can write from the Feedback page — guests too.</p>
        ) : (
          <div className="space-y-2.5 max-h-[26rem] overflow-y-auto scroll-elegant pr-1">
            {items.map((f) => (
              <div key={f.id} className={`rounded-xl border px-3 py-2.5 ${f.status === 'OPEN' ? 'border-gold/50 bg-gold/[0.04]' : ''}`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span>{FB_KINDS[f.kind] ?? f.kind}</span>
                  <Badge variant="outline" className="text-[10px] capitalize">{f.topic}</Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {f.user ? `${f.user.name ?? f.user.email} (${f.user.role.toLowerCase()})` : (f.name ?? 'guest')}
                  </span>
                  {f.email && !f.user && <span className="text-[10px] text-muted-foreground">· {f.email}</span>}
                  {f.page && <span className="text-[10px] text-muted-foreground">· from {f.page}</span>}
                  <span className="text-[10px] text-muted-foreground ml-auto">{new Date(f.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-xs mt-1.5 leading-relaxed whitespace-pre-wrap">{f.message}</p>
                {f.adminNote && (
                  <p className="text-[11px] mt-1.5 rounded-lg bg-accent/50 px-2.5 py-1.5">Note to member: {f.adminNote}</p>
                )}
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {FB_STATUSES.map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatus(f.id, s)}
                      className={`rounded-full border px-2 py-0.5 text-[10px] transition-colors ${
                        f.status === s ? 'bg-primary text-primary-foreground border-primary' : 'text-muted-foreground hover:bg-muted/60'
                      }`}
                    >
                      {FB_STATUS_LABEL[s]}
                    </button>
                  ))}
                  <button
                    onClick={() => { setNoteFor(f.id); setNoteDraft(f.adminNote ?? '') }}
                    className="rounded-full border border-dashed px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted/60"
                  >
                    {f.adminNote ? 'edit note' : 'add note'}
                  </button>
                  <a
                    className="text-[10px] text-primary underline underline-offset-2"
                    href={adminWhatsAppUrl(`Feedback reply — ${f.kind} about "${f.topic}"`)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    reply on WhatsApp
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
      <Dialog open={!!noteFor} onOpenChange={(o) => !o && setNoteFor(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Note to the member</DialogTitle>
            <DialogDescription className="text-xs">
              Shown on their “my submissions” list together with the status (e.g. planned, shipped).
            </DialogDescription>
          </DialogHeader>
          <Textarea value={noteDraft} onChange={(e) => setNoteDraft(e.target.value.slice(0, 1000))} rows={4} placeholder="Jazakallahu khayran — this is planned for v1.8…" />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNoteFor(null)}>Cancel</Button>
            <Button onClick={() => noteFor && saveNote(noteFor)}>Save note</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

// ─────────── announcements — rich overlay designer ───────────

type Theme = 'emerald' | 'gold' | 'night' | 'rose'
const THEME_LABEL: Record<Theme, string> = {
  emerald: 'Emerald (classic)',
  gold: 'Golden (festive)',
  night: 'Night (elegant)',
  rose: 'Rose (urgent care)',
}

function AnnouncementComposer({ onPosted }: { onPosted: () => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [marquee, setMarquee] = useState('')
  const [theme, setTheme] = useState<Theme>('emerald')
  const [media, setMedia] = useState<{ file: File; kind: 'image' | 'video' } | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [mediaUrl, setMediaUrl] = useState<string | null>(null)

  // manage published announcements
  const active = useApiData<{ posts: FeedPost[] }>('/community/posts?announcementsOnly=1')

  function onMedia(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : null
    if (!kind) {
      toast.error('Choose an image (≤6 MB) or a video (≤15 MB)')
      return
    }
    if (kind === 'image' && f.size > 6 * 1024 * 1024) {
      toast.error('Images are limited to 6 MB')
      return
    }
    if (kind === 'video' && f.size > 15 * 1024 * 1024) {
      toast.error('Videos are limited to 15 MB')
      return
    }
    setMedia({ file: f, kind })
    setMediaUrl(URL.createObjectURL(f))
  }

  async function publish() {
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('body', body.trim())
      fd.append('kind', 'announcement')
      fd.append(
        'meta',
        JSON.stringify({
          title: title.trim() || undefined,
          marquee: marquee.trim() || undefined,
          theme,
        }),
      )
      if (media) fd.append('media', media.file, media.kind === 'video' ? 'announcement.mp4' : 'announcement.png')
      const res = await fetch('/api/community/posts', { method: 'POST', body: fd, credentials: 'same-origin' })
      const out = await res.json().catch(() => ({}) as { ok?: boolean; error?: string })
      if (!res.ok || out.ok === false) throw new ApiError(out.error || 'Could not publish', res.status)
      toast.success('Announcement published — members see it as a beautiful overlay with a cancel button')
      setTitle(''); setBody(''); setMarquee(''); setMedia(null); setMediaUrl(null)
      active.refetch()
      onPosted()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not publish')
    } finally {
      setBusy(false)
    }
  }

  async function unpublish(id: string) {
    try {
      await apiDelete(`/community/posts/${id}`)
      toast.success('Announcement removed everywhere')
      active.refetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed')
    }
  }

  const canPublish = body.trim().length >= 3

  return (
    <Card className="rounded-2xl border-gold/40">
      <CardContent className="p-4 space-y-3">
        <div className="text-sm font-medium">📢 Announcement designer — overlay, art &amp; moving text</div>
        <p className="text-[11px] text-muted-foreground">
          Published announcements appear as an elegant overlay for every member (with a clear cancel button) and stay pinned to the community feed until you remove them.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <Label>Headline (optional)</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="e.g. Live hifz circle this Saturday" className="mt-1.5" aria-label="Announcement headline" />
          </div>
          <div>
            <Label>Theme</Label>
            <Select value={theme} onValueChange={(v) => setTheme(v as Theme)}>
              <SelectTrigger className="mt-1.5" aria-label="Announcement theme"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(THEME_LABEL) as Theme[]).map((t) => <SelectItem key={t} value={t}>{THEME_LABEL[t]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div>
          <Label>Message ({body.length}/1000)</Label>
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value.slice(0, 1000))} placeholder="Write the announcement body — warm, clear, and short." className="mt-1.5" aria-label="Announcement body" />
        </div>

        <div>
          <Label>Moving ticker text (optional — scrolls across the overlay)</Label>
          <Input value={marquee} onChange={(e) => setMarquee(e.target.value.slice(0, 120))} placeholder="e.g. Memorize • Revise • Understand — together" className="mt-1.5" aria-label="Moving ticker text" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs rounded-full border px-3 py-1.5 cursor-pointer hover:bg-muted/60">
            🖼 {media ? media.file.name : media ? 'Change art' : 'Attach image or video (optional)'}
            <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="hidden" onChange={onMedia} aria-label="Announcement media" />
          </label>
          {media && <Badge variant="outline" className="text-[10px]">{media.kind === 'video' ? '🎥 video' : '🖼 image'} · {Math.round(media.file.size / 1024)} KB</Badge>}
          {media && (
            <Button size="sm" variant="ghost" className="text-destructive h-7" onClick={() => { setMedia(null); setMediaUrl(null) }}>Remove</Button>
          )}
          <div className="flex gap-2 ml-auto">
            <Button size="sm" variant="outline" disabled={!canPublish} onClick={() => setPreviewOpen(true)}>Preview overlay</Button>
            <Button size="sm" disabled={busy || !canPublish} onClick={publish}>{busy ? 'Publishing…' : 'Publish announcement'}</Button>
          </div>
        </div>

        {/* live list of published announcements */}
        <div className="pt-2 border-t space-y-1.5">
          <div className="text-xs font-medium pt-1">Published ({active.data?.posts.length ?? '…'})</div>
          {active.loading && !active.data ? null : active.data?.posts.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">None right now.</p>
          ) : (
            active.data?.posts.map((p) => {
              const m = p.meta || {}
              return (
                <div key={p.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                  <span className="font-medium truncate max-w-48">{typeof m.title === 'string' && m.title ? m.title : p.body.slice(0, 48)}</span>
                  <Badge variant="outline" className="text-[9px]">overlay</Badge>
                  {p.media && <Badge variant="outline" className="text-[9px]">{p.media.kind === 'video' ? '🎥' : '🖼'} art</Badge>}
                  <span className="text-[10px] text-muted-foreground">{new Date(p.createdAt).toLocaleDateString()}</span>
                  <Button size="sm" variant="ghost" className="text-destructive h-6 text-[10px] ml-auto" onClick={() => unpublish(p.id)}>Unpublish</Button>
                </div>
              )
            })
          )}
        </div>
      </CardContent>

      {/* preview dialog — mirrors what members will see */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden">
          <div className={`px-6 pt-6 pb-4 text-center ${theme === 'emerald' ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white' : theme === 'gold' ? 'bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-600 text-white' : theme === 'night' ? 'bg-gradient-to-r from-slate-800 via-slate-700 to-slate-900 text-slate-100' : 'bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 text-white'}`}>
            <div className="text-[10px] uppercase tracking-widest opacity-80 mb-1">Announcement from the admin</div>
            <h2 className="text-xl font-semibold">{title || 'Community announcement'}</h2>
          </div>
          {mediaUrl && media?.kind === 'image' && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl} alt="Announcement art preview" className="w-full max-h-56 object-cover" />
          )}
          {mediaUrl && media?.kind === 'video' && <video src={mediaUrl} controls muted className="w-full max-h-56 bg-black" />}
          <div className="px-6 py-4">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-center">{body || 'Your message appears here.'}</p>
          </div>
          {marquee && (
            <div className="mx-4 mb-4 overflow-hidden rounded-xl border py-2 bg-muted">
              <div className="qareen-marquee whitespace-nowrap text-sm font-medium px-4">{marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {marquee}</div>
            </div>
          )}
          <DialogFooter className="px-6 pb-5">
            <Button variant="outline" className="w-full" onClick={() => setPreviewOpen(false)}>Close preview</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

// ─────────── user management ───────────

function UserManager({ onAudit, me, isSuper }: { onAudit: () => void; me: { id: string; email: string }; isSuper: boolean }) {
  const [q, setQ] = useState('')
  const [role, setRole] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [confirmDelete, setConfirmDelete] = useState<UserRow | null>(null)
  const path = `/admin/users?q=${encodeURIComponent(q)}&role=${role === 'all' ? '' : role}&status=${status === 'all' ? '' : status}&page=${page}&pageSize=12`
  const { data, loading, error, refetch } = useApiData<UsersPage>(path)

  function search() { setPage(1); refetch() }

  async function patchUser(u: UserRow, patch: { role?: string; status?: string }) {
    try {
      await apiPatch(`/admin/users/${u.id}`, patch)
      toast.success(`${u.name || u.email}: ${patch.role ? 'role → ' + patch.role : ''}${patch.role && patch.status ? ', ' : ''}${patch.status ? 'status → ' + patch.status : ''}`)
      refetch()
      onAudit()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }

  async function delUser() {
    if (!confirmDelete) return
    try {
      await apiDelete(`/admin/users/${confirmDelete.id}`)
      toast.success('Account erased with all its data (audit-logged)')
      setConfirmDelete(null)
      refetch()
      onAudit()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="text-sm font-medium flex-1 min-w-40">User management ({data?.total ?? '…'})</div>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="h-8 text-xs w-44" aria-label="Search users" />
          <Select value={role} onValueChange={(v) => { setRole(v); setPage(1) }}>
            <SelectTrigger className="w-28 h-8 text-xs" aria-label="Filter role"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1) }}>
            <SelectTrigger className="w-28 h-8 text-xs" aria-label="Filter status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="DELETED">Suspended</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={search}>Search</Button>
        </div>

        {loading && !data ? (
          <Spinner />
        ) : error ? (
          <div className="text-xs text-destructive">{error}</div>
        ) : data && data.users.length === 0 ? (
          <p className="text-xs text-muted-foreground">No accounts match.</p>
        ) : data && (
          <div className="space-y-1.5 max-h-96 overflow-y-auto scroll-elegant">
            {data.users.map((u) => {
              const isMe = u.id === me.id
              return (
                <div key={u.id} className="rounded-xl border px-3 py-2.5 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-sm">{u.name || '—'}</span>
                    <span className="text-muted-foreground">{u.email}</span>
                    <Badge variant="outline" className="text-[9px]">{u.role}</Badge>
                    <Badge variant="outline" className={`text-[9px] ${u.status === 'ACTIVE' ? '' : 'border-destructive/50 text-destructive'}`}>{u.status === 'ACTIVE' ? 'active' : 'suspended'}</Badge>
                    {!u.emailVerified && <Badge variant="outline" className="text-[9px]">unverified</Badge>}
                    {u.xp > 0 && <span className="text-[10px] text-muted-foreground">{u.xp} XP · {u.streak}-day</span>}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    joined {new Date(u.createdAt).toLocaleDateString()} · {u.hifzPassages} passages · {u.classesTaught} classes taught · {u.classesJoined} joined
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Select value={u.role} onValueChange={(v) => patchUser(u, { role: v })} disabled={isMe}>
                      <SelectTrigger className="h-7 text-[11px] w-36" aria-label={`Change role of ${u.email}`}><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-56">
                        {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {u.status === 'ACTIVE' ? (
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={isMe} onClick={() => patchUser(u, { status: 'DELETED' })}>Suspend</Button>
                    ) : (
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => patchUser(u, { status: 'ACTIVE' })}>Reactivate</Button>
                    )}
                    {isSuper && <Button size="sm" variant="destructive" className="h-7 text-[11px]" disabled={isMe || u.isSuperAdmin} onClick={() => setConfirmDelete(u)}>Erase</Button>}
                    {isMe && <span className="text-[10px] text-muted-foreground">(this is your account)</span>}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between text-xs">
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</Button>
            <span className="text-muted-foreground">Page {data.page} of {data.pages}</span>
            <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next →</Button>
          </div>
        )}
      </CardContent>

      <Dialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Erase account permanently?</DialogTitle>
            <DialogDescription className="text-xs">
              {confirmDelete?.name || confirmDelete?.email} and all of their learning data will be removed for good. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="destructive" onClick={delUser}>Erase forever</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

// ─────────── community moderation ───────────

function ModerationBox({ stats }: { stats: AdminStats }) {
  const { data, loading, error, refetch } = useApiData<{ posts: FeedPost[] }>('/community/posts')
  const [busyId, setBusyId] = useState<string | null>(null)

  async function act(id: string, fn: () => Promise<unknown>, msg: string) {
    setBusyId(id)
    try {
      await fn()
      toast.success(msg)
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusyId(null) }
  }

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-medium">Community moderation</div>
          <Button size="sm" variant="ghost" onClick={refetch}>Refresh</Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Member updates auto-delete within 72 hours at most. Hidden posts stay out of members&apos; sight until they expire; pinning honours &ldquo;keep it longer&rdquo; requests received on WhatsApp.
        </p>
        {loading && !data ? (
          <Spinner />
        ) : error ? (
          <div className="text-xs text-destructive">{error}</div>
        ) : data && data.posts.length === 0 ? (
          <p className="text-xs text-muted-foreground">The feed is empty — nothing to moderate.</p>
        ) : data && (
          <div className="space-y-1.5 max-h-80 overflow-y-auto scroll-elegant">
            {data.posts.map((p) => (
              <div key={p.id} className={`rounded-xl border px-3 py-2 text-xs space-y-1.5 ${p.status === 'HIDDEN' ? 'border-destructive/30 opacity-80' : ''}`}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{p.author}</span>
                  <Badge variant="outline" className="text-[9px]">{p.kind}</Badge>
                  {p.pinned && <Badge variant="outline" className="text-[9px] border-gold/50 text-gold">pinned</Badge>}
                  {p.status === 'HIDDEN' && <Badge variant="outline" className="text-[9px] border-destructive/50 text-destructive">hidden</Badge>}
                  <span className="text-[10px] text-muted-foreground ml-auto">
                    {p.expiresAt ? `expires ${new Date(p.expiresAt).toLocaleString()}` : 'permanent'}
                  </span>
                </div>
                <div className="text-muted-foreground line-clamp-2">{p.body}</div>
                <div className="flex flex-wrap gap-1.5">
                  {p.status === 'HIDDEN' ? (
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busyId === p.id} onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: 'unhide' }), 'Visible again')}>Unhide</Button>
                  ) : (
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busyId === p.id} onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: 'hide' }), 'Hidden from members')}>Hide</Button>
                  )}
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busyId === p.id} onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: p.pinned ? 'unpin' : 'pin' }), p.pinned ? 'Unpinned' : 'Pinned to top')}>{p.pinned ? 'Unpin' : 'Pin'}</Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busyId === p.id}>Keep longer ▾</Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="rounded-xl">
                      <DropdownMenuLabel className="text-[10px]">Extend lifetime</DropdownMenuLabel>
                      <DropdownMenuItem onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: 'extend', hours: 24 }), 'Extended by 24h')}>+24 hours</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: 'extend', hours: 48 }), 'Extended by 48h')}>+48 hours</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: 'extend', hours: 168 }), 'Extended by 7 days')}>+7 days</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: 'extend', hours: 720 }), 'Extended by 30 days')}>+30 days</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => act(p.id, () => apiPatch(`/community/posts/${p.id}`, { action: 'permanent' }), 'Now permanent (pinned)')}>Make permanent</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button size="sm" variant="destructive" className="h-7 text-[11px]" disabled={busyId === p.id} onClick={() => act(p.id, () => apiDelete(`/community/posts/${p.id}`), 'Deleted (audit-logged)')}>Delete</Button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="text-[10px] text-muted-foreground pt-1 border-t">
          {stats.community.posts} total posts · {stats.community.likes} likes · {stats.community.hidden} hidden · {stats.community.media} recitations stored
        </div>
      </CardContent>
    </Card>
  )
}

function MiniStat({ label, value }: { label: string; value: number | string }) {
  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <div className="text-xl font-semibold text-primary">{value}</div>
        <div className="text-xs text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  )
}

// Keep the old named export for compatibility with any external references.
export { AdminPanel as Admin }
