'use client'

// Qareen Control Center — super-admin surface for every app-wide setting.
import { useState } from 'react'
import { useSession, type User } from '../store'
import { apiPost, apiPatch, apiDelete, useApiData } from '../api'
import { Spinner, EmptyState } from '../ui'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

type Settings = {
  features: { community: boolean; communityEmbeds: boolean; uploads: boolean; adsEnabled: boolean; liveClasses: boolean; leaderboardAds: boolean }
  limits: { maxUploadMb: number; maxPostHours: number; maxActiveUploadsPerUser: number; feedAdEveryNPosts: number }
  contact: { superAdminEmail: string }
}

type AdminUser = { id: string; email: string; name: string | null; role: string; isSuperAdmin: boolean; status: string }
type Campaign = { id: string; title: string; sponsorName: string | null; body: string | null; targetUrl: string | null; placement: string; status: string; priority: number }
type LiveClass = { id: string; title: string; provider: string; joinUrl: string; status: string; isPublic: boolean; startsAt: string | null }
type Quota = { id: string; reason: string; requestedMb: number | null; status: string; createdAt: string; user: { email: string; name: string | null } }

const TABS = ['Settings', 'Users', 'Admins', 'Sponsored ads', 'Live classes', 'Requests', 'Storage'] as const
type Tab = typeof TABS[number]

export default function ControlCenter() {
  const { user } = useSession()
  const [tab, setTab] = useState<Tab>('Settings')
  const settings = useApiData<{ settings: Settings; defaults: Settings }>((user?.role==='ADMIN'||user?.isSuperAdmin) ? '/admin/settings' : null)
  const admins = useApiData<{ admins: AdminUser[] }>(user?.isSuperAdmin && tab === 'Admins' ? '/admin/admins' : null)
  const users = useApiData<{ users: any[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Users' ? '/admin/users' : null)
  const ads = useApiData<{ campaigns: Campaign[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Sponsored ads' ? '/admin/ads' : null)
  const classes = useApiData<{ classes: LiveClass[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Live classes' ? '/admin/live-classes' : null)
  const quotas = useApiData<{ requests: Quota[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Requests' ? '/admin/quota-requests' : null)
  const storage = useApiData<{ uploads: number; activeUploads: number; totalBytes: number; pendingRequests: number }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Storage' ? '/admin/uploads' : null)

  if (!user) return <EmptyState icon="🔐" title="Sign in first" />
  if (user.role !== 'ADMIN' && !user.isSuperAdmin) return <EmptyState icon="⛔" title="Admin only" hint="This control surface is reserved for administrators." />

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto pb-32 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Control Center</h1>
          <p className="text-xs text-muted-foreground">Absolute app-wide control — features, limits, ads, admins, live classes and requests.</p>
        </div>
        <Badge variant="outline" className="border-gold text-gold-foreground">{user.isSuperAdmin ? 'SUPER ADMIN' : 'ADMIN'}</Badge>
      </div>
      <div className="flex gap-1.5 overflow-x-auto scroll-elegant">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1.5 text-xs whitespace-nowrap ${tab === t ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted/50'}`}>{t}</button>
        ))}
      </div>

      {tab === 'Settings' && (settings.loading ? <Spinner /> : settings.data ? <SettingsPanel s={settings.data.settings} refetch={settings.refetch} /> : null)}
      {tab === 'Users' && (users.loading ? <Spinner /> : <UsersPanel users={users.data?.users ?? []} refetch={users.refetch} />)}
      {tab === 'Admins' && (admins.loading ? <Spinner /> : <AdminPanel admins={admins.data?.admins ?? []} me={user} refetch={admins.refetch} />)}
      {tab === 'Sponsored ads' && (ads.loading ? <Spinner /> : <AdsPanel ads={ads.data?.campaigns ?? []} refetch={ads.refetch} />)}
      {tab === 'Live classes' && (classes.loading ? <Spinner /> : <ClassesPanel classes={classes.data?.classes ?? []} refetch={classes.refetch} />)}
      {tab === 'Requests' && (quotas.loading ? <Spinner /> : <RequestsPanel requests={quotas.data?.requests ?? []} refetch={quotas.refetch} />)}
      {tab === 'Storage' && (storage.loading ? <Spinner /> : <Card className="rounded-2xl"><CardContent className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        <Stat label="Uploaded files" value={storage.data?.uploads ?? 0} />
        <Stat label="Active posts" value={storage.data?.activeUploads ?? 0} />
        <Stat label="Storage used" value={`${((storage.data?.totalBytes ?? 0) / 1024 / 1024).toFixed(1)} MB`} />
        <Stat label="Pending requests" value={storage.data?.pendingRequests ?? 0} />
      </CardContent></Card>)}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div><div className="text-2xl font-semibold text-primary">{value}</div><div className="text-xs text-muted-foreground">{label}</div></div>
}

function SettingsPanel({ s, refetch }: { s: Settings; refetch: () => void }) {
  const [draft, setDraft] = useState<Settings>(JSON.parse(JSON.stringify(s)))
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      await apiPatch('/admin/settings', { settings: draft })
      toast.success('App settings updated')
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(false) }
  }
  const feat = (key: keyof Settings['features'], label: string, desc: string) => (
    <div key={key} className="flex items-center justify-between gap-3 rounded-xl border p-3">
      <div><div className="text-sm font-medium">{label}</div><div className="text-[11px] text-muted-foreground">{desc}</div></div>
      <Switch checked={draft.features[key]} onCheckedChange={(v) => setDraft({ ...draft, features: { ...draft.features, [key]: v } })} />
    </div>
  )
  return (
    <Card className="rounded-2xl">
      <CardHeader><CardTitle className="text-base">Features &amp; limits</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-2">
          {feat('community', 'Community', 'Feed, posts, comments, leaderboard')}
          {feat('communityEmbeds', 'Video embeds', 'YouTube, TikTok, Facebook, Instagram, X')}
          {feat('uploads', 'Uploads', 'Member audio/video attachments')}
          {feat('adsEnabled', 'Sponsored ads', 'Free-first: off until you enable it')}
          {feat('liveClasses', 'Live classes', 'Link + Jitsi rooms')}
          {feat('leaderboardAds', 'Leaderboard ads', 'Small sponsored card on the leaderboard')}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Label className="space-y-1.5 text-xs">Max upload (MB)
            <Input type="number" min={1} max={100} value={draft.limits.maxUploadMb} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, maxUploadMb: Number(e.target.value) } })} />
          </Label>
          <Label className="space-y-1.5 text-xs">Max post duration (hours, ≤72)
            <Input type="number" min={1} max={72} value={draft.limits.maxPostHours} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, maxPostHours: Number(e.target.value) } })} />
          </Label>
          <Label className="space-y-1.5 text-xs">Active uploads per member
            <Input type="number" min={1} max={100} value={draft.limits.maxActiveUploadsPerUser} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, maxActiveUploadsPerUser: Number(e.target.value) } })} />
          </Label>
          <Label className="space-y-1.5 text-xs">Feed ad every N posts
            <Input type="number" min={2} max={20} value={draft.limits.feedAdEveryNPosts} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, feedAdEveryNPosts: Number(e.target.value) } })} />
          </Label>
          <Label className="space-y-1.5 text-xs sm:col-span-2">Contact email for upgrade requests
            <Input value={draft.contact.superAdminEmail} onChange={(e) => setDraft({ ...draft, contact: { ...draft.contact, superAdminEmail: e.target.value } })} />
          </Label>
        </div>
        <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save app settings'}</Button>
      </CardContent>
    </Card>
  )
}

function AdminPanel({ admins, me, refetch }: { admins: AdminUser[]; me: User; refetch: () => void }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [name, setName] = useState(''), [sa, setSa] = useState(false)
  const [busy, setBusy] = useState(false)
  async function create() {
    setBusy(true)
    try {
      const res = await apiPost<{ admin: AdminUser }>('/admin/admins', { email, password, name, superAdmin: sa })
      toast.success(`Admin created — give them these login details: ${res.admin.email} / ${password}`)
      setEmail(''); setPassword(''); setName(''); setSa(false)
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(false) }
  }
  return (
    <div className="space-y-3">
      <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Create an admin (super-admin only)</CardTitle></CardHeader><CardContent className="grid sm:grid-cols-2 gap-3">
        <Label className="text-xs">Email <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@example.org" /></Label>
        <Label className="text-xs">Temporary password <Input type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" /></Label>
        <Label className="text-xs">Name <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" /></Label>
        <div className="flex items-center gap-2 pt-6"><Switch checked={sa} onCheckedChange={setSa} /><span className="text-xs">Also a super admin</span></div>
        <div className="sm:col-span-2"><Button onClick={create} disabled={busy || !email || password.length < 8}>{busy ? 'Creating…' : 'Create admin & show login details'}</Button></div>
      </CardContent></Card>
      <Card className="rounded-2xl"><CardContent className="p-4 space-y-2">
        {admins.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-sm">
            <div><div className="font-medium">{a.name || 'Unnamed admin'} {a.isSuperAdmin && <Badge variant="outline" className="ml-1 border-gold text-gold-foreground">super</Badge>}</div><div className="text-xs text-muted-foreground">{a.email} · {a.status}</div></div>
            {a.id !== me.id && <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { if (!confirm(`Remove admin access for ${a.email}?`)) return; try { await apiDelete(`/admin/admins?id=${a.id}`); toast.success('Admin removed'); refetch() } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } }}>Remove</Button>}
          </div>
        ))}
      </CardContent></Card>
    </div>
  )
}

function AdsPanel({ ads, refetch }: { ads: Campaign[]; refetch: () => void }) {
  const [f, setF] = useState({ title: '', sponsorName: '', body: '', targetUrl: '', imageUrl: '', placement: 'FEED', status: 'ACTIVE', priority: '0' })
  async function create() {
    try { await apiPost('/admin/ads', { ...f, priority: Number(f.priority) }); toast.success('Campaign created'); setF({ ...f, title: '', body: '', sponsorName: '', targetUrl: '', imageUrl: '' }); refetch() }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }
  return (
    <div className="space-y-3">
      <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">New sponsored placement</CardTitle></CardHeader><CardContent className="grid sm:grid-cols-2 gap-3">
        {(['title', 'sponsorName', 'body', 'targetUrl', 'imageUrl', 'priority'] as const).map((k) => (
          <Label key={k} className="text-xs">{k.replace(/([A-Z])/g, ' $1')} <Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Label>
        ))}
        <Label className="text-xs">Placement
          <select className="mt-1 w-full rounded-md border bg-background p-2 text-sm" value={f.placement} onChange={(e) => setF({ ...f, placement: e.target.value })}><option>FEED</option><option>DASHBOARD</option><option>LEADERBOARD</option></select>
        </Label>
        <Label className="text-xs">Status
          <select className="mt-1 w-full rounded-md border bg-background p-2 text-sm" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option>ACTIVE</option><option>PAUSED</option><option>DRAFT</option></select>
        </Label>
        <div className="sm:col-span-2"><Button onClick={create} disabled={!f.title}>Create campaign</Button></div>
      </CardContent></Card>
      {ads.length === 0 ? <EmptyState title="No campaigns yet" hint="Ads stay off until you enable them in Settings." /> : ads.map((a) => (
        <Card key={a.id} className="rounded-2xl"><CardContent className="p-4 flex items-center justify-between gap-3">
          <div><div className="font-medium text-sm">{a.title} <Badge variant="outline" className="ml-1">{a.status}</Badge></div><div className="text-xs text-muted-foreground">{a.placement} · {a.sponsorName || 'no sponsor name'} · priority {a.priority}</div></div>
          <div className="flex gap-1.5"><Button size="sm" variant="outline" onClick={async () => { await apiPatch('/admin/ads', { id: a.id, status: a.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' }); refetch() }}>{a.status === 'ACTIVE' ? 'Pause' : 'Activate'}</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { await apiDelete(`/admin/ads?id=${a.id}`); refetch() }}>Delete</Button></div>
        </CardContent></Card>
      ))}
    </div>
  )
}

function ClassesPanel({ classes, refetch }: { classes: LiveClass[]; refetch: () => void }) {
  return classes.length === 0 ? <EmptyState title="No live classes yet" hint="Teachers can create link or Jitsi classes; they appear here for approval/moderation." /> : (
    <div className="space-y-2">{classes.map((c) => (
      <Card key={c.id} className="rounded-2xl"><CardContent className="p-4 flex items-center justify-between gap-3">
        <div><div className="font-medium text-sm">{c.title} <Badge variant="outline" className="ml-1">{c.status}</Badge></div><div className="text-xs text-muted-foreground">{c.provider} · {c.isPublic ? 'public' : 'private'} · {c.startsAt ? new Date(c.startsAt).toLocaleString() : 'unscheduled'}</div></div>
        <div className="flex gap-1.5"><Button size="sm" variant="outline" onClick={() => window.open(c.joinUrl, '_blank', 'noopener,noreferrer')}>Open</Button><Button size="sm" variant="ghost" onClick={async () => { await apiPatch('/admin/live-classes', { id: c.id, status: c.status === 'CANCELLED' ? 'SCHEDULED' : 'CANCELLED' }); refetch() }}>{c.status === 'CANCELLED' ? 'Restore' : 'Cancel'}</Button></div>
      </CardContent></Card>
    ))}</div>
  )
}

function RequestsPanel({ requests, refetch }: { requests: Quota[]; refetch: () => void }) {
  if (!requests.length) return <EmptyState title="No upgrade requests" hint="Members contact the super admin here for extra uploads or longer posts." />
  return <div className="space-y-2">{requests.map((r) => (
    <Card key={r.id} className="rounded-2xl"><CardContent className="p-4 space-y-2">
      <div className="flex items-center justify-between text-sm"><div className="font-medium">{r.user.name || r.user.email}</div><Badge variant="outline">{r.status}</Badge></div>
      <p className="text-xs text-muted-foreground">{r.reason}</p>
      <div className="text-[10px] text-muted-foreground">{r.requestedMb ? `${r.requestedMb} MB requested · ` : ''}{new Date(r.createdAt).toLocaleString()}</div>
      <div className="flex gap-2 justify-end"><Button size="sm" variant="outline" onClick={async () => { await apiPatch('/admin/quota-requests', { id: r.id, status: 'REJECTED' }); refetch() }}>Reject</Button><Button size="sm" onClick={async () => { await apiPatch('/admin/quota-requests', { id: r.id, status: 'APPROVED' }); toast.success('Approved — contact the member with the details'); refetch() }}>Approve</Button></div>
    </CardContent></Card>
  ))}</div>
}

function UsersPanel({ users, refetch }: { users: any[]; refetch: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  async function act(userId: string, action: string, extra?: Record<string, unknown>) {
    setBusy(userId + action)
    try {
      await apiPost('/admin/users', { userId, action, ...extra })
      toast.success('Updated')
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(null) }
  }
  async function resetFocus(userId: string) {
    setBusy(userId + 'focus')
    try {
      await apiPost('/admin/hifz-focus/reset', { userId, reason: 'Admin/support reset from control center' })
      toast.success('Active Hifz focus session reset')
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(null) }
  }
  return (
    <div className="space-y-3">
      <Card className="rounded-2xl"><CardContent className="p-4 text-sm text-muted-foreground">
        Manage teacher approvals, upgraded member badges, and active Hifz focus locks. Super admin can also change roles via API.
      </CardContent></Card>
      {users.length === 0 && <EmptyState icon="👥" title="No users found" />}
      {users.map((u) => (
        <Card key={u.id} className="rounded-2xl">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="font-medium text-sm flex items-center gap-2">{u.name || 'Unnamed'} <span className="text-xs text-muted-foreground">{u.email}</span></div>
                <div className="text-xs text-muted-foreground mt-1">Role: {u.role} · Teacher: {u.teacherStatus || 'NONE'} · Member: {u.memberTier || 'STANDARD'}{u.isSuperAdmin ? ' · SUPER ADMIN' : ''}</div>
                {u.teacherCredentials && <div className="text-xs mt-2"><span className="font-medium">Credentials:</span> {u.teacherCredentials}</div>}
                {u.teacherCvUrl && <div className="text-xs"><span className="font-medium">CV:</span> <a className="text-primary underline" href={u.teacherCvUrl} target="_blank" rel="noreferrer">{u.teacherCvUrl}</a></div>}
                {u.teacherCertificateUrl && <div className="text-xs"><span className="font-medium">Certificate:</span> <a className="text-primary underline" href={u.teacherCertificateUrl} target="_blank" rel="noreferrer">{u.teacherCertificateUrl}</a></div>}
                {u.teacherBio && <div className="text-xs text-muted-foreground mt-1">{u.teacherBio}</div>}
              </div>
              <div className="flex gap-2 flex-wrap">
                {u.teacherStatus === 'PENDING' && (
                  <>
                    <Button size="sm" disabled={busy===u.id+'approve_teacher'} onClick={() => act(u.id, 'approve_teacher')}>Approve teacher</Button>
                    <Button size="sm" variant="outline" disabled={busy===u.id+'reject_teacher'} onClick={() => act(u.id, 'reject_teacher')}>Reject</Button>
                  </>
                )}
                {u.teacherStatus === 'APPROVED' && u.role === 'TEACHER' && (
                  <Button size="sm" variant="outline" disabled={busy===u.id+'reject_teacher'} onClick={() => act(u.id, 'reject_teacher', { note: 'Access removed by admin' })}>Revoke teacher</Button>
                )}
                <Button size="sm" variant="outline" disabled={busy===u.id+'set_member_tier'} onClick={() => act(u.id, 'set_member_tier', { memberTier: u.memberTier === 'UPGRADED' ? 'STANDARD' : 'UPGRADED' })}>
                  {u.memberTier === 'UPGRADED' ? 'Remove upgraded badge' : 'Mark as upgraded'}
                </Button>
                <Button size="sm" variant="ghost" disabled={busy===u.id+'focus'} onClick={() => resetFocus(u.id)}>Reset Hifz focus</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
