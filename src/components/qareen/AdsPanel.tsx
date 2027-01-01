'use client'

// Sponsored campaigns manager for the Control Center. Every campaign field can
// be created, edited, paused/activated or deleted with confirmation. Saving
// broadcasts an app event so open public surfaces refresh immediately.

import { useState } from 'react'
import { toast } from 'sonner'
import { apiDelete, apiPatch, apiPost } from './api'
import { broadcastAppEvent } from '@/lib/app-events'
import { isSafeAdMediaUrl, resolveAdMedia } from '@/lib/ad-media'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from './ui'

export type Campaign = {
  id: string
  title: string
  sponsorName: string | null
  body: string | null
  imageUrl: string | null
  mediaUrl?: string | null
  mediaType?: string | null
  targetUrl: string | null
  placement: string
  status: string
  priority: number
  startsAt: string | null
  endsAt: string | null
  createdAt?: string
  updatedAt?: string
}

type Draft = {
  title: string
  sponsorName: string
  body: string
  mediaUrl: string
  mediaType: string
  targetUrl: string
  placement: string
  status: string
  priority: string
  startsAt: string
  endsAt: string
}

const PLACEMENTS = ['FEED', 'DASHBOARD', 'LEADERBOARD'] as const
const STATUSES = ['ACTIVE', 'PAUSED', 'DRAFT'] as const

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalInput(value: string): string | null {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

function draftFrom(campaign?: Campaign | null): Draft {
  return {
    title: campaign?.title ?? '',
    sponsorName: campaign?.sponsorName ?? '',
    body: campaign?.body ?? '',
    mediaUrl: campaign?.mediaUrl ?? campaign?.imageUrl ?? '',
    mediaType: campaign?.mediaType === 'video' || campaign?.mediaType === 'image' ? campaign.mediaType : '',
    targetUrl: campaign?.targetUrl ?? '',
    placement: campaign?.placement ?? 'FEED',
    status: campaign?.status ?? 'ACTIVE',
    priority: String(campaign?.priority ?? 0),
    startsAt: toLocalInput(campaign?.startsAt),
    endsAt: toLocalInput(campaign?.endsAt),
  }
}

function scheduleLabel(campaign: Campaign): string {
  if (!campaign.startsAt && !campaign.endsAt) return 'Always on while active'
  const fmt = (iso: string) => new Date(iso).toLocaleString()
  if (campaign.startsAt && campaign.endsAt) return `${fmt(campaign.startsAt)} → ${fmt(campaign.endsAt)}`
  if (campaign.startsAt) return `Starts ${fmt(campaign.startsAt)}`
  return `Ends ${fmt(campaign.endsAt!)}`
}

function CampaignEditor({
  campaign,
  onSaved,
  onCancel,
}: {
  campaign?: Campaign | null
  onSaved: (campaign: Campaign) => void
  onCancel: () => void
}) {
  const editing = !!campaign
  const [d, setD] = useState<Draft>(() => draftFrom(campaign))
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }))

  const title = d.title.trim()
  const targetUrl = d.targetUrl.trim()
  const mediaUrl = d.mediaUrl.trim()
  const mediaPreview = resolveAdMedia({ mediaUrl, mediaType: d.mediaType || null })
  const startsAt = fromLocalInput(d.startsAt)
  const endsAt = fromLocalInput(d.endsAt)
  const priorityNumber = Number(d.priority)
  const priorityError = d.priority.trim() !== '' && (!Number.isFinite(priorityNumber) || priorityNumber < 0 || priorityNumber > 100)
  const urlError = !!targetUrl && !/^https?:\/\//i.test(targetUrl)
  const mediaError = !!mediaUrl && !isSafeAdMediaUrl(mediaUrl)
  const dateError = !!d.startsAt && !startsAt
    ? 'Start date is invalid.'
    : !!d.endsAt && !endsAt
      ? 'End date is invalid.'
      : startsAt && endsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()
        ? 'End date must be after the start date.'
        : ''
  const canSave = title.length > 0 && !urlError && !mediaError && !priorityError && !dateError && !busy

  async function save() {
    if (!canSave) return
    setBusy(true)
    try {
      const payload = {
        ...(editing ? { id: campaign!.id } : {}),
        title,
        sponsorName: d.sponsorName.trim(),
        body: d.body.trim(),
        mediaUrl,
        mediaType: d.mediaType || null,
        targetUrl,
        placement: d.placement,
        status: d.status,
        priority: Math.max(0, Math.min(100, Math.round(priorityNumber || 0))),
        startsAt,
        endsAt,
      }
      const res = editing
        ? await apiPatch<{ campaign: Campaign }>('/admin/ads', payload)
        : await apiPost<{ campaign: Campaign }>('/admin/ads', payload)
      toast.success(editing ? 'Campaign updated' : 'Campaign created')
      broadcastAppEvent('ads')
      onSaved(res.campaign)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save campaign')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <Label className="text-xs" htmlFor="ad-title">Title</Label>
          <Input id="ad-title" value={d.title} maxLength={120} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Support the Hifz library" className="mt-1.5" />
        </div>
        <div>
          <Label className="text-xs" htmlFor="ad-sponsor">Sponsor name</Label>
          <Input id="ad-sponsor" value={d.sponsorName} maxLength={120} onChange={(e) => set('sponsorName', e.target.value)} className="mt-1.5" />
        </div>
        <div>
          <Label className="text-xs" htmlFor="ad-priority">Priority (0–100)</Label>
          <Input id="ad-priority" type="number" min={0} max={100} step={1} value={d.priority} onChange={(e) => set('priority', e.target.value)} className="mt-1.5" aria-invalid={priorityError || undefined} />
          {priorityError && <p className="text-[11px] text-destructive mt-1">Priority must be between 0 and 100.</p>}
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs" htmlFor="ad-body">Body <span className="text-muted-foreground">({d.body.length}/500)</span></Label>
          <Textarea id="ad-body" rows={3} maxLength={500} value={d.body} onChange={(e) => set('body', e.target.value)} className="mt-1.5" />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs" htmlFor="ad-media">Image or video link (optional — any http(s) link)</Label>
          <div className="mt-1.5 flex flex-col sm:flex-row gap-2">
            <Input id="ad-media" value={d.mediaUrl} maxLength={1000} onChange={(e) => set('mediaUrl', e.target.value)} placeholder="https://…/image.jpg or https://…/clip.mp4" aria-invalid={mediaError || undefined} />
            <select
              aria-label="Media type"
              className="rounded-md border bg-background p-2 text-sm sm:w-36"
              value={d.mediaType}
              onChange={(e) => set('mediaType', e.target.value)}
            >
              <option value="">Auto-detect</option>
              <option value="image">Image</option>
              <option value="video">Video</option>
            </select>
          </div>
          {mediaError && <p className="text-[11px] text-destructive mt-1">Media link must start with http://, https:// or a site path</p>}
        </div>
        <div>
          <Label className="text-xs" htmlFor="ad-target">Target URL (optional)</Label>
          <Input id="ad-target" value={d.targetUrl} maxLength={1000} onChange={(e) => set('targetUrl', e.target.value)} placeholder="https://…" className="mt-1.5" aria-invalid={urlError || undefined} />
          {urlError && <p className="text-[11px] text-destructive mt-1">Target URL must start with http:// or https://</p>}
        </div>
        <div>
          <Label className="text-xs" htmlFor="ad-placement">Placement</Label>
          <select id="ad-placement" className="mt-1.5 w-full rounded-md border bg-background p-2 text-sm" value={d.placement} onChange={(e) => set('placement', e.target.value)}>
            {PLACEMENTS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <Label className="text-xs" htmlFor="ad-status">Status</Label>
          <select id="ad-status" className="mt-1.5 w-full rounded-md border bg-background p-2 text-sm" value={d.status} onChange={(e) => set('status', e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <Label className="text-xs" htmlFor="ad-start">Starts (optional)</Label>
          <Input id="ad-start" type="datetime-local" value={d.startsAt} onChange={(e) => set('startsAt', e.target.value)} className="mt-1.5" />
        </div>
        <div>
          <Label className="text-xs" htmlFor="ad-end">Ends (optional)</Label>
          <Input id="ad-end" type="datetime-local" value={d.endsAt} onChange={(e) => set('endsAt', e.target.value)} className="mt-1.5" />
        </div>
      </div>
      {dateError && <p className="text-[11px] text-destructive">{dateError}</p>}
      {mediaPreview.url && (
        <div className="rounded-xl border bg-muted/20 p-2">
          <div className="text-[10px] text-muted-foreground mb-1">{mediaPreview.kind === 'video' ? 'Video preview' : 'Image preview'}</div>
          {mediaPreview.kind === 'video' ? (
            <video src={mediaPreview.url} controls muted playsInline preload="metadata" className="max-h-40 w-full rounded-lg bg-black" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaPreview.url} alt="Campaign media preview" className="max-h-32 rounded-lg object-cover" />
          )}
        </div>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button type="button" disabled={!canSave} onClick={() => void save()}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create campaign'}</Button>
      </div>
    </div>
  )
}

export function AdsPanel({ ads, refetch }: { ads: Campaign[]; refetch: () => void }) {
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<Campaign | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Campaign | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  async function toggleStatus(campaign: Campaign) {
    const nextStatus = campaign.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    setTogglingId(campaign.id)
    try {
      await apiPatch('/admin/ads', { id: campaign.id, status: nextStatus })
      toast.success(nextStatus === 'ACTIVE' ? 'Campaign activated' : 'Campaign paused')
      broadcastAppEvent('ads')
      refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update campaign')
    } finally {
      setTogglingId(null)
    }
  }

  async function remove() {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await apiDelete(`/admin/ads?id=${encodeURIComponent(pendingDelete.id)}`)
      toast.success('Campaign deleted')
      broadcastAppEvent('ads')
      setPendingDelete(null)
      refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete campaign')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Sponsored campaigns</h2>
          <p className="text-[11px] text-muted-foreground">Active campaigns appear in their chosen placement while ads are enabled in Settings. Changes take effect immediately.</p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>+ New campaign</Button>
      </div>

      {ads.length === 0 ? (
        <EmptyState title="No campaigns yet" hint="Ads stay off until you enable them in Settings." />
      ) : ads.map((a) => (
        <Card key={a.id} className="rounded-2xl">
          <CardContent className="p-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex gap-3 min-w-0 flex-1">
              {(a.mediaUrl || a.imageUrl) && (() => {
                const m = resolveAdMedia({ mediaUrl: a.mediaUrl, imageUrl: a.imageUrl, mediaType: a.mediaType })
                return m.kind === 'video' ? (
                  <div className="h-16 w-20 rounded-lg border bg-black/80 text-white flex items-center justify-center text-[10px] shrink-0" aria-label="Video campaign">▶ Video</div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url ?? ''} alt="" className="h-16 w-20 rounded-lg border object-cover shrink-0" />
                )
              })()}
              <div className="min-w-0">
                <div className="font-medium text-sm break-words">
                  {a.title}
                  <Badge variant="outline" className="ml-1.5">{a.status}</Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5 break-words">
                  {a.placement} · {a.sponsorName || 'no sponsor name'} · priority {a.priority}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">{scheduleLabel(a)}</div>
                {a.body && <p className="text-xs text-muted-foreground mt-1 line-clamp-2 break-words">{a.body}</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="outline" onClick={() => setEditing(a)}>Edit</Button>
              <Button size="sm" variant="outline" disabled={togglingId === a.id} onClick={() => void toggleStatus(a)}>
                {a.status === 'ACTIVE' ? 'Pause' : 'Activate'}
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setPendingDelete(a)}>Delete</Button>
            </div>
          </CardContent>
        </Card>
      ))}

      <Dialog open={createOpen} onOpenChange={(open) => { if (!open) setCreateOpen(false) }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto scroll-elegant">
          <DialogHeader>
            <DialogTitle className="text-base">New sponsored campaign</DialogTitle>
            <DialogDescription className="text-xs">Set the copy, art, placement and schedule. It goes live as soon as its status is Active and the date window allows.</DialogDescription>
          </DialogHeader>
          {createOpen && (
            <CampaignEditor
              key="new-campaign"
              onSaved={() => { setCreateOpen(false); refetch() }}
              onCancel={() => setCreateOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto scroll-elegant">
          <DialogHeader>
            <DialogTitle className="text-base">Edit campaign</DialogTitle>
            <DialogDescription className="text-xs">Saving updates every public placement immediately.</DialogDescription>
          </DialogHeader>
          {editing && (
            <CampaignEditor
              key={editing.id}
              campaign={editing}
              onSaved={() => { setEditing(null); refetch() }}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingDelete} onOpenChange={(open) => { if (!open) setPendingDelete(null) }}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Delete this campaign?</DialogTitle>
            <DialogDescription className="text-xs">
              {pendingDelete ? `“${pendingDelete.title}” will stop appearing in every placement immediately. This cannot be undone.` : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => setPendingDelete(null)}>Keep</Button>
            <Button type="button" variant="destructive" disabled={deleting} onClick={() => void remove()}>{deleting ? 'Deleting…' : 'Yes, delete'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
