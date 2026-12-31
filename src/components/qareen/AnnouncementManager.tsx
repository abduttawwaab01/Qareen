'use client'

// Shared announcement editor + manager used by Control Center, /admin and the
// Community feed. Editing keeps the announcement's id and media semantics, and
// every edit/delete action is confirmed and audit-logged by the API.
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { apiDelete, useApiData, ApiError } from './api'
import { broadcastAppEvent } from '@/lib/app-events'
import type { FeedPost } from './views/Community'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState, Spinner } from './ui'

export type AnnouncementTheme = 'emerald' | 'gold' | 'night' | 'rose'
export const ANNOUNCEMENT_THEME_LABEL: Record<AnnouncementTheme, string> = {
  emerald: 'Emerald (classic)',
  gold: 'Golden (festive)',
  night: 'Night (elegant)',
  rose: 'Rose (urgent care)',
}
export const ANNOUNCEMENT_THEME_HEAD: Record<AnnouncementTheme, string> = {
  emerald: 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white',
  gold: 'bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-600 text-white',
  night: 'bg-gradient-to-r from-slate-800 via-slate-700 to-slate-900 text-slate-100',
  rose: 'bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 text-white',
}

export function announcementTheme(meta: Record<string, unknown> | undefined): AnnouncementTheme {
  const t = meta?.theme
  return typeof t === 'string' && t in ANNOUNCEMENT_THEME_LABEL ? (t as AnnouncementTheme) : 'emerald'
}

function mediaPreviewUrl(post: FeedPost): string {
  return `/api/community/posts/${post.id}/media${post.media?.id ? `?v=${encodeURIComponent(post.media.id)}` : ''}`
}

type EditorProps = {
  post?: FeedPost
  onSaved: () => void
  onCancel?: () => void
}

export function AnnouncementEditor({ post, onSaved, onCancel }: EditorProps) {
  const editing = !!post
  const initialMeta = post?.meta || {}
  const [title, setTitle] = useState(typeof initialMeta.title === 'string' ? initialMeta.title : '')
  const [body, setBody] = useState(post?.body || '')
  const [marquee, setMarquee] = useState(typeof initialMeta.marquee === 'string' ? initialMeta.marquee : '')
  const [theme, setTheme] = useState<AnnouncementTheme>(announcementTheme(initialMeta))
  const [file, setFile] = useState<{ file: File; kind: 'image' | 'video' } | null>(null)
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [removedExisting, setRemovedExisting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl) }, [fileUrl])

  const existingMedia = post?.media && !removedExisting ? post.media : null
  const canSave = body.trim().length >= 3 && !busy

  function chooseFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : null
    if (!kind) { toast.error('Choose an image (≤6 MB) or a video (≤15 MB)'); return }
    if (kind === 'image' && f.size > 6 * 1024 * 1024) { toast.error('Images are limited to 6 MB'); return }
    if (kind === 'video' && f.size > 15 * 1024 * 1024) { toast.error('Videos are limited to 15 MB'); return }
    if (fileUrl) URL.revokeObjectURL(fileUrl)
    setFile({ file: f, kind })
    setFileUrl(URL.createObjectURL(f))
    setRemovedExisting(false)
  }

  function clearNewFile() {
    if (fileUrl) URL.revokeObjectURL(fileUrl)
    setFile(null)
    setFileUrl(null)
  }

  async function save() {
    if (!canSave) return
    setBusy(true)
    try {
      const fd = new FormData()
      if (editing) fd.append('action', 'edit')
      fd.append('body', body.trim())
      fd.append('kind', 'announcement')
      fd.append('meta', JSON.stringify({ title: title.trim(), marquee: marquee.trim(), theme }))
      if (file) fd.append('media', file.file, file.kind === 'video' ? 'announcement.mp4' : 'announcement.png')
      if (editing && removedExisting && !file) fd.append('removeMedia', '1')
      const res = await fetch(editing ? `/api/community/posts/${post!.id}` : '/api/community/posts', {
        method: editing ? 'PATCH' : 'POST',
        body: fd,
        credentials: 'same-origin',
      })
      const out = await res.json().catch(() => ({})) as { ok?: boolean; error?: string }
      if (!res.ok || out.ok === false) throw new ApiError(out.error || 'Could not save the announcement', res.status)
      toast.success(editing ? 'Announcement updated everywhere' : 'Announcement published — members see it as an overlay with a cancel button')
      broadcastAppEvent('announcements')
      if (!editing) {
        setTitle(''); setBody(''); setMarquee(''); setTheme('emerald')
        clearNewFile(); setRemovedExisting(false)
      }
      onSaved()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not save the announcement')
    } finally {
      setBusy(false)
    }
  }

  const previewBody = body || 'Your message appears here.'
  const previewTitle = title || 'Community announcement'

  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs">Headline (optional)</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} placeholder="e.g. Live hifz circle this Saturday" className="mt-1.5" aria-label="Announcement headline" />
        </div>
        <div>
          <Label className="text-xs">Theme</Label>
          <Select value={theme} onValueChange={(v) => setTheme(v as AnnouncementTheme)}>
            <SelectTrigger className="mt-1.5" aria-label="Announcement theme"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(ANNOUNCEMENT_THEME_LABEL) as AnnouncementTheme[]).map((t) => <SelectItem key={t} value={t}>{ANNOUNCEMENT_THEME_LABEL[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label className="text-xs">Message ({body.length}/1000)</Label>
        <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value.slice(0, 1000))} placeholder="Write the announcement body — warm, clear, and short." className="mt-1.5" aria-label="Announcement body" />
      </div>

      <div>
        <Label className="text-xs">Moving ticker text (optional — scrolls across the overlay)</Label>
        <Input value={marquee} onChange={(e) => setMarquee(e.target.value.slice(0, 120))} placeholder="e.g. Memorize • Revise • Understand — together" className="mt-1.5" aria-label="Moving ticker text" />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs rounded-full border px-3 py-1.5 cursor-pointer hover:bg-muted/60">
            🖼 {file ? file.file.name : existingMedia ? 'Replace image or video' : 'Attach image or video (optional)'}
            <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="hidden" onChange={chooseFile} aria-label="Announcement media" />
          </label>
          {file && (
            <>
              <Badge variant="outline" className="text-[10px]">{file.kind === 'video' ? '🎥 video' : '🖼 image'} · {Math.round(file.file.size / 1024)} KB · new</Badge>
              <Button type="button" size="sm" variant="ghost" className="text-destructive h-7" onClick={clearNewFile}>Cancel new art</Button>
            </>
          )}
          {!file && existingMedia && (
            <>
              <Badge variant="outline" className="text-[10px]">{existingMedia.kind === 'video' ? '🎥 video' : '🖼 image'} · current art</Badge>
              <Button type="button" size="sm" variant="ghost" className="text-destructive h-7" onClick={() => setRemovedExisting(true)}>Remove art</Button>
            </>
          )}
          {!file && !existingMedia && removedExisting && (
            <Badge variant="outline" className="text-[10px]">art will be removed on save</Badge>
          )}
        </div>
        {fileUrl && file?.kind === 'image' && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fileUrl} alt="New announcement art preview" className="w-full max-h-48 object-cover rounded-xl border" />
        )}
        {fileUrl && file?.kind === 'video' && <video src={fileUrl} controls muted className="w-full max-h-48 rounded-xl border bg-black" />}
        {!fileUrl && existingMedia && post && (
          // eslint-disable-next-line @next/next/no-img-element
          existingMedia.kind === 'image'
            ? <img src={mediaPreviewUrl(post)} alt="Current announcement art" className="w-full max-h-40 object-cover rounded-xl border" />
            : <video src={mediaPreviewUrl(post)} controls muted className="w-full max-h-40 rounded-xl border bg-black" />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={body.trim().length < 3} onClick={() => setPreviewOpen(true)}>Preview overlay</Button>
        <Button type="button" size="sm" disabled={!canSave} onClick={() => void save()}>{busy ? (editing ? 'Saving…' : 'Publishing…') : (editing ? 'Save changes' : 'Publish announcement')}</Button>
        {onCancel && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>}
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden">
          <div className={`px-6 pt-6 pb-4 text-center ${ANNOUNCEMENT_THEME_HEAD[theme]}`}>
            <div className="text-[10px] uppercase tracking-widest opacity-80 mb-1">Announcement from the admin</div>
            <h2 className="text-xl font-semibold">{previewTitle}</h2>
          </div>
          {fileUrl && file?.kind === 'image' && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileUrl} alt="Announcement art preview" className="w-full max-h-56 object-cover" />
          )}
          {fileUrl && file?.kind === 'video' && <video src={fileUrl} controls muted className="w-full max-h-56 bg-black" />}
          {!fileUrl && existingMedia && post && (
            existingMedia.kind === 'image'
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={mediaPreviewUrl(post)} alt="Announcement art preview" className="w-full max-h-56 object-cover" />
              : <video src={mediaPreviewUrl(post)} controls muted className="w-full max-h-56 bg-black" />
          )}
          <div className="px-6 py-4">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-center">{previewBody}</p>
          </div>
          {marquee && (
            <div className="mx-4 mb-4 overflow-hidden rounded-xl border py-2 bg-muted">
              <div className="qareen-marquee whitespace-nowrap text-sm font-medium px-4">{marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {marquee}</div>
            </div>
          )}
          <DialogFooter className="px-6 pb-5">
            <Button type="button" variant="outline" className="w-full" onClick={() => setPreviewOpen(false)}>Close preview</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function AnnouncementManager({ onChanged }: { onChanged?: () => void }) {
  const announcements = useApiData<{ posts: FeedPost[] }>('/community/posts?announcementsOnly=1')
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<FeedPost | null>(null)
  const [pendingDelete, setPendingDelete] = useState<FeedPost | null>(null)
  const [deleting, setDeleting] = useState(false)

  const posts = announcements.data?.posts ?? []
  const sorted = useMemo(() => posts, [posts])

  async function remove() {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await apiDelete(`/community/posts/${pendingDelete.id}`)
      toast.success('Announcement deleted everywhere')
      broadcastAppEvent('announcements')
      setPendingDelete(null)
      announcements.refetch()
      onChanged?.()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to delete announcement')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card className="rounded-2xl border-gold/40">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-sm font-medium">📢 Announcement manager</div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Published announcements appear as an overlay for every member and stay pinned to the community feed. Edit or delete any of them here.</p>
          </div>
          <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>+ New announcement</Button>
        </div>

        {announcements.loading && !announcements.data ? <Spinner /> : announcements.error ? (
          <p className="text-xs text-destructive">{announcements.error}</p>
        ) : sorted.length === 0 ? (
          <p className="text-[11px] text-muted-foreground">No announcements right now.</p>
        ) : (
          <div className="space-y-2 border-t pt-3">
            {sorted.map((p) => {
              const m = p.meta || {}
              const title = typeof m.title === 'string' && m.title ? m.title : ''
              const editedAt = typeof m.editedAt === 'string' ? m.editedAt : ''
              return (
                <div key={p.id} className="flex flex-wrap items-start gap-2 rounded-xl border px-3 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium break-words">{title || 'Community announcement'}</div>
                    <div className="text-muted-foreground line-clamp-2 mt-0.5 break-words whitespace-pre-wrap">{p.body}</div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <Badge variant="outline" className="text-[9px]">overlay</Badge>
                      {p.media && <Badge variant="outline" className="text-[9px]">{p.media.kind === 'video' ? '🎥' : '🖼'} art</Badge>}
                      {typeof m.theme === 'string' && <Badge variant="outline" className="text-[9px]">{m.theme}</Badge>}
                      <span className="text-[10px] text-muted-foreground">{new Date(p.createdAt).toLocaleString()}</span>
                      {editedAt && <span className="text-[10px] text-muted-foreground">· edited {new Date(editedAt).toLocaleString()}</span>}
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setEditing(p)}>Edit</Button>
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-[11px] text-destructive" onClick={() => setPendingDelete(p)}>Delete</Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto scroll-elegant">
          <DialogHeader>
            <DialogTitle className="text-base">New announcement</DialogTitle>
            <DialogDescription className="text-xs">Design the overlay members will see. You can edit or remove it later at any time.</DialogDescription>
          </DialogHeader>
          <AnnouncementEditor onSaved={() => { setCreateOpen(false); announcements.refetch(); onChanged?.() }} onCancel={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto scroll-elegant">
          <DialogHeader>
            <DialogTitle className="text-base">Edit announcement</DialogTitle>
            <DialogDescription className="text-xs">Changes update every surface and show the revised overlay once to members who dismissed the previous version.</DialogDescription>
          </DialogHeader>
          {editing && <AnnouncementEditor key={editing.id} post={editing} onSaved={() => { setEditing(null); announcements.refetch(); onChanged?.() }} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingDelete} onOpenChange={(open) => { if (!open) setPendingDelete(null) }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Delete this announcement?</DialogTitle>
            <DialogDescription className="text-xs">
              It will be removed from the overlay, the community feed and every other management surface immediately. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setPendingDelete(null)}>Keep</Button>
            <Button type="button" variant="destructive" disabled={deleting} onClick={() => void remove()}>{deleting ? 'Deleting…' : 'Yes, delete'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
