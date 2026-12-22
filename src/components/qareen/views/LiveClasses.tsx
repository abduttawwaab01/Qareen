'use client'

// Free live classes — link-based meetings or an optional Jitsi room embedded
// right here. No paid provider, no platform branding, no barrier to joining.
import { useState } from 'react'
import { useSession } from '../store'
import { apiDelete, apiPatch, apiPost, useApiData, ApiError } from '../api'
import { Spinner, EmptyState } from '../ui'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'

type LiveClass = {
  id: string
  title: string
  description: string | null
  hostName: string | null
  hostUserId: string | null
  provider: 'jitsi' | 'link'
  joinUrl: string
  embedUrl: string | null
  roomName: string | null
  startsAt: string | null
  status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED'
  isPublic: boolean
  createdById: string | null
}

export default function LiveClasses() {
  const { user } = useSession()
  const classes = useApiData<{ classes: LiveClass[]; enabled: boolean }>(user ? '/live-classes' : null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<LiveClass | null>(null)
  const canHost = !!user && (user.role === 'ADMIN' || (user.role === 'TEACHER' && user.teacherStatus === 'APPROVED'))

  async function remove(id: string) {
    if (!confirm('Delete this live class?')) return
    try {
      await apiDelete(`/live-classes/${id}`)
      toast.success('Class deleted')
      classes.refetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not delete class')
    }
  }

  if (!user) return <EmptyState icon="🎥" title="Sign in to join live classes" hint="Free for every member — no subscription, just a sincere gathering." />
  if (classes.loading && !classes.data) return <Spinner />

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto pb-32 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Free live classes</h1>
        <p className="text-xs text-muted-foreground mt-0.5">Learn together with a teacher — join by link, or use an in-app Jitsi room.</p>
      </div>

      {classes.data?.enabled === false && (
        <Card className="rounded-2xl border-gold/40 bg-gold/5"><CardContent className="p-4 text-sm">Live classes are paused by the administrator right now. Please check back soon.</CardContent></Card>
      )}

      {canHost && <HostForm key={editing?.id ?? 'new'} onCreated={() => classes.refetch()} editing={editing} onCancelEdit={() => setEditing(null)} onSaved={() => { setEditing(null); classes.refetch() }} />}

      {(classes.data?.classes.length ?? 0) === 0 ? (
        <EmptyState icon="🕌" title="No classes scheduled yet" hint={canHost ? 'Host the first one with the form above.' : 'A teacher will schedule a class here soon.'} />
      ) : (
        <div className="space-y-3">
          {classes.data?.classes.map((c) => {
            const mine = !!user && (user.role === 'ADMIN' || c.hostUserId === user.id || c.createdById === user.id)
            return (
            <Card key={c.id} className="rounded-2xl">
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-medium">{c.title}</h2>
                      {c.status === 'LIVE' && <Badge className="bg-destructive text-destructive-foreground text-[9px]">LIVE</Badge>}
                      <Badge variant="outline" className="text-[9px]">{c.embedUrl ? 'In-app room available' : c.provider === 'jitsi' ? 'Jitsi room' : 'Meeting link'}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {c.hostName || 'Qareen teacher'}
                      {c.startsAt ? ` · ${new Date(c.startsAt).toLocaleString()}` : ' · time to be announced'}
                    </div>
                    {c.description && <p className="mt-2 text-xs leading-relaxed">{c.description}</p>}
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <Button size="sm" onClick={() => window.open(c.joinUrl, '_blank', 'noopener,noreferrer')}>Join ↗</Button>
                    {c.embedUrl && (
                      <Button size="sm" variant="outline" onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                        {openId === c.id ? 'Hide room' : 'Open in-app room'}
                      </Button>
                    )}
                    {mine && <Button size="sm" variant="ghost" onClick={() => { setEditing(c); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</Button>}
                    {mine && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove(c.id)}>Delete</Button>}
                  </div>
                </div>
                {openId === c.id && c.embedUrl && (
                  <iframe
                    src={c.embedUrl}
                    title={`Live class: ${c.title}`}
                    className="aspect-video w-full rounded-xl border bg-black/5"
                    allow="camera; microphone; fullscreen; display-capture; autoplay"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                )}
              </CardContent>
            </Card>
          )})}
        </div>
      )}
    </div>
  )
}

function HostForm({ onCreated, editing, onCancelEdit, onSaved }: { onCreated: () => void; editing: LiveClass | null; onCancelEdit: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(editing?.title ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [provider, setProvider] = useState<'jitsi' | 'link' | 'both'>(
    editing ? (editing.embedUrl && editing.provider === 'link' ? 'both' : editing.provider) : 'jitsi'
  )
  const [joinUrl, setJoinUrl] = useState(editing?.provider === 'link' ? editing.joinUrl : '')
  const [roomName, setRoomName] = useState(editing?.roomName ?? '')
  const [startsAt, setStartsAt] = useState(editing?.startsAt ? new Date(editing.startsAt).toISOString().slice(0, 16) : '')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!title.trim()) return
    setBusy(true)
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        provider,
        joinUrl: provider === 'link' || provider === 'both' ? joinUrl.trim() : undefined,
        roomName: provider === 'jitsi' || provider === 'both' ? roomName.trim() || undefined : undefined,
        startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
      }
      if (editing) {
        await apiPatch(`/live-classes/${editing.id}`, payload)
        toast.success('Class updated')
        onSaved()
      } else {
        await apiPost('/live-classes', payload)
        toast.success('Class scheduled — it now appears for members')
        onCreated()
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not save the class')
    } finally {
      setBusy(false)
    }
  }

  const needsLink = provider === 'link' || provider === 'both'
  return (
    <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">{editing ? 'Edit live class' : 'Host a free class'}</CardTitle></CardHeader><CardContent className="grid sm:grid-cols-2 gap-3">
      <Label className="text-xs sm:col-span-2">Title <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tajweed: the subtleties of ikhfa" /></Label>
      <Label className="text-xs sm:col-span-2">Description <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What will we cover?" /></Label>
      <Label className="text-xs">Meeting mode
        <select className="mt-1 w-full rounded-md border bg-background p-2 text-sm" value={provider} onChange={(e) => setProvider(e.target.value as 'jitsi' | 'link' | 'both')}>
          <option value="jitsi">Jitsi room (embeds here)</option>
          <option value="link">External meeting link (Google Meet/Zoom/etc.)</option>
          <option value="both">External link + in-app Jitsi room</option>
        </select>
      </Label>
      <Label className="text-xs">Starts at <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></Label>
      {(provider === 'jitsi' || provider === 'both') && (
        <Label className="text-xs sm:col-span-2">Jitsi room name (optional) <Input value={roomName} onChange={(e) => setRoomName(e.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80))} placeholder="Leave blank for a private random room" /></Label>
      )}
      {needsLink && (
        <Label className="text-xs sm:col-span-2">Meeting link <Input value={joinUrl} onChange={(e) => setJoinUrl(e.target.value)} placeholder="https://meet.google.com/..." /></Label>
      )}
      <div className="sm:col-span-2 flex gap-2">
        <Button onClick={submit} disabled={busy || !title.trim() || (needsLink && !/^https?:\/\//i.test(joinUrl))}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Schedule class'}</Button>
        {editing && <Button variant="ghost" onClick={onCancelEdit}>Cancel</Button>}
      </div>
      <p className="text-[10px] text-muted-foreground sm:col-span-2">Free and optional. Jitsi rooms are created on meet.jit.si. External links (Google Meet, Zoom, etc.) can also include an in-app Jitsi room.</p>
    </CardContent></Card>
  )
}
