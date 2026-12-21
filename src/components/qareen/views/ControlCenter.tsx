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
  features: { community: boolean; communityEmbeds: boolean; uploads: boolean; adsEnabled: boolean; liveClasses: boolean; leaderboardAds: boolean; [key: string]: boolean }
  limits: { maxUploadMb: number; maxPostHours: number; maxActiveUploadsPerUser: number; feedAdEveryNPosts: number }
  contact: { superAdminEmail: string }
}

type AdminUser = { id: string; email: string; name: string | null; role: string; isSuperAdmin: boolean; status: string }
type Campaign = { id: string; title: string; sponsorName: string | null; body: string | null; targetUrl: string | null; placement: string; status: string; priority: number }
type LiveClass = { id: string; title: string; provider: string; joinUrl: string; status: string; isPublic: boolean; startsAt: string | null }
type Quota = { id: string; reason: string; requestedMb: number | null; status: string; createdAt: string; user: { email: string; name: string | null } }
type FeedbackRow = { id: string; kind: string; topic: string; message: string; page: string | null; appVersion: string | null; status: string; adminNote: string | null; createdAt: string; name: string | null; email: string | null; user: { id: string; name: string | null; email: string; role: string } | null }
type Activity = {
  counts: Record<string, number>
  posts: { id: string; body: string; kind: string; status: string; createdAt: string; user: { id: string; name: string | null; email: string } }[]
  comments: { id: string; body: string; kind: string; createdAt: string; user: { id: string; name: string | null; email: string }; post: { id: string; body: string } }[]
  likes: { id: string; createdAt: string; user: { id: string; name: string | null; email: string }; post: { id: string; body: string } }[]
  feedback: FeedbackRow[]
  users: { id: string; name: string | null; email: string; role: string; isSuperAdmin: boolean; status: string; teacherStatus: string; memberTier: string; createdAt: string }[]
  quizzes: { id: string; correct: number; total: number; accuracy: number; kind: string; scope: string; createdAt: string; user: { id: string; name: string | null; email: string } }[]
  lessons: { id: string; lessonKey: string; score: number; completedAt: string; user: { id: string; name: string | null; email: string } }[]
  classes: { id: string; title: string; hostName: string | null; status: string; startsAt: string | null; createdAt: string }[]
  focus: { id: string; userId: string; sessionId: string; currentIndex: number; startedAt: string; updatedAt: string; clearReason: string | null }[]
  audit: { id: string; action: string; entity: string; entityId: string | null; actorEmail: string | null; metaJson: string; createdAt: string }[]
}

const TABS = ['Settings', 'Users', 'Admins', 'Activity', 'Feedback', 'Sponsored ads', 'Live classes', 'Requests', 'Storage'] as const
type Tab = typeof TABS[number]

export default function ControlCenter() {
  const { user } = useSession()
  const [tab, setTab] = useState<Tab>('Settings')
  const settings = useApiData<{ settings: Settings; defaults: Settings }>((user?.role==='ADMIN'||user?.isSuperAdmin) ? '/admin/settings' : null)
  const admins = useApiData<{ admins: AdminUser[] }>(user?.isSuperAdmin && tab === 'Admins' ? '/admin/admins' : null)
  const users = useApiData<{ users: any[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Users' ? '/admin/users' : null)
  const activity = useApiData<Activity>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Activity' ? '/admin/activity' : null)
  const feedback = useApiData<{ feedback: FeedbackRow[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Feedback' ? '/feedback' : null)
  const ads = useApiData<{ campaigns: Campaign[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Sponsored ads' ? '/admin/ads' : null)
  const classes = useApiData<{ classes: LiveClass[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Live classes' ? '/admin/live-classes' : null)
  const quotas = useApiData<{ requests: Quota[] }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Requests' ? '/admin/quota-requests' : null)
  const storage = useApiData<{ uploads: number; activeUploads: number; totalBytes: number; pendingRequests: number }>((user?.role==='ADMIN'||user?.isSuperAdmin) && tab === 'Storage' ? '/admin/uploads' : null)

  if (!user) return <EmptyState icon="🔐" title="Sign in first" />
  if (user.role !== 'ADMIN' && !user.isSuperAdmin) return <EmptyState icon="⛔" title="Admin only" hint="This control surface is reserved for administrators." />

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto pb-32 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Control Center</h1>
          <p className="text-xs text-muted-foreground">
            {user.isSuperAdmin
              ? 'Super admin portal — you can control app settings, users, admins, feedback, ads, live classes, requests and storage from here. App-level limits are bypassed for your account (platform limits may still apply).'
              : 'Admin control surface — manage features, users, feedback, ads, live classes and requests.'}
          </p>
        </div>
        <Badge variant="outline" className="border-gold text-gold-foreground w-fit">{user.isSuperAdmin ? 'SUPER ADMIN' : 'ADMIN'}</Badge>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <QuickAction label="Settings" hint="Features & limits" active={tab==='Settings'} onClick={() => setTab('Settings')} />
        <QuickAction label="Users" hint="Roles, teachers, badges" active={tab==='Users'} onClick={() => setTab('Users')} />
        <QuickAction label="Activity" hint="All interactions" active={tab==='Activity'} onClick={() => setTab('Activity')} />
        <QuickAction label="Feedback" hint="Inbox & status" active={tab==='Feedback'} onClick={() => setTab('Feedback')} />
        <QuickAction label="Requests" hint="Quota & upgrades" active={tab==='Requests'} onClick={() => setTab('Requests')} />
        {user.isSuperAdmin && <QuickAction label="Admins" hint="Create & remove admins" active={tab==='Admins'} onClick={() => setTab('Admins')} />}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 scroll-elegant">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-2 text-xs whitespace-nowrap min-h-[36px] ${tab === t ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted/50 bg-background'}`}>{t}</button>
        ))}
      </div>

      {tab === 'Settings' && (settings.loading ? <Spinner /> : settings.data ? <SettingsPanel s={settings.data.settings} refetch={settings.refetch} isSuper={!!user.isSuperAdmin} /> : null)}
      {tab === 'Users' && (users.loading ? <Spinner /> : <UsersPanel users={users.data?.users ?? []} refetch={users.refetch} isSuper={!!user.isSuperAdmin} />)}
      {tab === 'Admins' && (admins.loading ? <Spinner /> : <AdminPanel admins={admins.data?.admins ?? []} me={user} refetch={admins.refetch} />)}
      {tab === 'Activity' && (activity.loading ? <Spinner /> : activity.data ? <ActivityPanel data={activity.data} /> : null)}
      {tab === 'Feedback' && (feedback.loading ? <Spinner /> : <FeedbackPanel items={feedback.data?.feedback ?? []} refetch={feedback.refetch} />)}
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

function QuickAction({ label, hint, active, onClick }: { label: string; hint: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`rounded-2xl border p-3 text-left transition-colors ${active ? 'border-primary bg-primary/5' : 'hover:bg-muted/40'}`}>
      <div className="text-sm font-medium">{label}</div>
      <div className="text-[11px] text-muted-foreground mt-0.5">{hint}</div>
    </button>
  )
}

function SettingsPanel({ s, refetch, isSuper }: { s: Settings; refetch: () => void; isSuper: boolean }) {
  const [draft, setDraft] = useState<Settings>(JSON.parse(JSON.stringify(s)))
  const [busy, setBusy] = useState(false)
  const [newFlag, setNewFlag] = useState('')
  const known = new Set(['community','communityEmbeds','uploads','adsEnabled','liveClasses','leaderboardAds'])
  async function save() {
    setBusy(true)
    try {
      await apiPatch('/admin/settings', { settings: draft })
      toast.success('App settings updated')
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(false) }
  }
  const feat = (key: string, label: string, desc: string, removable = false) => (
    <div key={key} className="flex items-center justify-between gap-3 rounded-xl border p-3">
      <div className="min-w-0"><div className="text-sm font-medium truncate">{label}</div><div className="text-[11px] text-muted-foreground">{desc}</div></div>
      <div className="flex items-center gap-2">
        {removable && isSuper && <Button size="sm" variant="ghost" className="text-destructive h-7 px-2" onClick={() => { const f = { ...draft.features }; delete f[key]; setDraft({ ...draft, features: f }) }}>Remove</Button>}
        <Switch checked={!!draft.features[key]} onCheckedChange={(v) => setDraft({ ...draft, features: { ...draft.features, [key]: v } })} />
      </div>
    </div>
  )
  const customFlags = Object.keys(draft.features).filter((k) => !known.has(k))
  return (
    <Card className="rounded-2xl">
      <CardHeader><CardTitle className="text-base">Features &amp; limits</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {isSuper && (
          <div className="rounded-xl border border-gold/40 bg-gold/5 p-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Super admin (limitless control):</span> you can control all app settings, add/remove custom feature flags, and app-level posting/upload limits are bypassed for your own account. Platform/storage/request limits may still apply.
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-2">
          {feat('community', 'Community', 'Feed, posts, comments, leaderboard')}
          {feat('communityEmbeds', 'Video embeds', 'YouTube, TikTok, Facebook, Instagram, X')}
          {feat('uploads', 'Uploads', 'Member audio/video attachments')}
          {feat('adsEnabled', 'Sponsored ads', 'Free-first: off until you enable it')}
          {feat('liveClasses', 'Live classes', 'Link + Jitsi rooms')}
          {feat('leaderboardAds', 'Leaderboard ads', 'Small sponsored card on the leaderboard')}
          {customFlags.map((k) => feat(k, k, 'Custom feature flag (super admin)', true))}
        </div>
        {isSuper && (
          <div className="flex gap-2 items-end">
            <Label className="space-y-1.5 text-xs flex-1">Add custom feature flag
              <Input value={newFlag} onChange={(e) => setNewFlag(e.target.value.replace(/[^a-zA-Z0-9_.-]/g, ''))} placeholder="e.g. ramadanMode" />
            </Label>
            <Button variant="outline" onClick={() => {
              const k = newFlag.trim()
              if (!k) return
              if (draft.features[k] !== undefined) { toast.error('Feature already exists'); return }
              setDraft({ ...draft, features: { ...draft.features, [k]: true } })
              setNewFlag('')
            }}>Add feature</Button>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <Label className="space-y-1.5 text-xs">Max upload (MB)
            <Input type="number" min={1} max={isSuper ? 100000 : 100} value={draft.limits.maxUploadMb} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, maxUploadMb: Number(e.target.value) } })} />
          </Label>
          <Label className="space-y-1.5 text-xs">Max post duration (hours{isSuper ? ', super admin can exceed' : ', ≤72'})
            <Input type="number" min={1} max={isSuper ? 876000 : 72} value={draft.limits.maxPostHours} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, maxPostHours: Number(e.target.value) } })} />
          </Label>
          <Label className="space-y-1.5 text-xs">Active uploads per member
            <Input type="number" min={1} max={isSuper ? 100000 : 100} value={draft.limits.maxActiveUploadsPerUser} onChange={(e) => setDraft({ ...draft, limits: { ...draft.limits, maxActiveUploadsPerUser: Number(e.target.value) } })} />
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
  if (!requests.length) return <EmptyState title="No upgrade requests" hint="Members can request extra uploads or longer posts here." />
  return <div className="space-y-2">{requests.map((r) => (
    <Card key={r.id} className="rounded-2xl"><CardContent className="p-4 space-y-2">
      <div className="flex items-center justify-between text-sm"><div className="font-medium">{r.user.name || r.user.email}</div><Badge variant="outline">{r.status}</Badge></div>
      <p className="text-xs text-muted-foreground">{r.reason}</p>
      <div className="text-[10px] text-muted-foreground">{r.requestedMb ? `${r.requestedMb} MB requested · ` : ''}{new Date(r.createdAt).toLocaleString()}</div>
      <div className="flex gap-2 justify-end"><Button size="sm" variant="outline" onClick={async () => { await apiPatch('/admin/quota-requests', { id: r.id, status: 'REJECTED' }); refetch() }}>Reject</Button><Button size="sm" onClick={async () => { await apiPatch('/admin/quota-requests', { id: r.id, status: 'APPROVED' }); toast.success('Approved — contact the member with the details'); refetch() }}>Approve</Button></div>
    </CardContent></Card>
  ))}</div>
}

function UsersPanel({ users, refetch, isSuper }: { users: any[]; refetch: () => void; isSuper: boolean }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [create, setCreate] = useState({ email: '', password: '', name: '', role: 'LEARNER', isSuperAdmin: false, memberTier: 'STANDARD' })
  const [creating, setCreating] = useState(false)
  async function createUser() {
    setCreating(true)
    try {
      const res = await apiPost<{ credentials: { email: string; password: string } }>('/admin/users/create', create)
      toast.success(`Account created — login: ${res.credentials.email} / ${res.credentials.password}`)
      setCreate({ email: '', password: '', name: '', role: 'LEARNER', isSuperAdmin: false, memberTier: 'STANDARD' })
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setCreating(false) }
  }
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
      {isSuper && (
        <Card className="rounded-2xl border-gold/40">
          <CardHeader><CardTitle className="text-base">Create an account (super admin)</CardTitle></CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-3">
            <Label className="text-xs">Email <Input value={create.email} onChange={(e) => setCreate({ ...create, email: e.target.value })} placeholder="learner@example.org" /></Label>
            <Label className="text-xs">Temporary password <Input value={create.password} onChange={(e) => setCreate({ ...create, password: e.target.value })} placeholder="At least 8 characters" /></Label>
            <Label className="text-xs">Name <Input value={create.name} onChange={(e) => setCreate({ ...create, name: e.target.value })} placeholder="Optional" /></Label>
            <Label className="text-xs">Role
              <select className="mt-1 w-full rounded-md border bg-background p-2 text-sm" value={create.role} onChange={(e) => setCreate({ ...create, role: e.target.value })}>
                {['LEARNER','HIFZ_STUDENT','TEACHER','PARENT','ADMIN'].map((r) => <option key={r}>{r}</option>)}
              </select>
            </Label>
            <Label className="text-xs">Member tier
              <select className="mt-1 w-full rounded-md border bg-background p-2 text-sm" value={create.memberTier} onChange={(e) => setCreate({ ...create, memberTier: e.target.value })}>
                <option>STANDARD</option><option>UPGRADED</option>
              </select>
            </Label>
            <div className="flex items-center gap-2 pt-6"><Switch checked={create.isSuperAdmin} onCheckedChange={(v) => setCreate({ ...create, isSuperAdmin: v })} /><span className="text-xs">Also a super admin</span></div>
            <div className="sm:col-span-2"><Button onClick={createUser} disabled={creating || !create.email || create.password.length < 8}>{creating ? 'Creating…' : 'Create account & show login details'}</Button></div>
          </CardContent>
        </Card>
      )}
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
function FeedbackPanel({ items, refetch }: { items: FeedbackRow[]; refetch: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  async function setStatus(id: string, status: string) {
    setBusy(id)
    try { await apiPatch(`/feedback/${id}`, { status }); toast.success('Feedback updated'); refetch() }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(null) }
  }
  async function saveNote(id: string, adminNote: string) {
    setBusy(id)
    try { await apiPatch(`/feedback/${id}`, { adminNote }); toast.success('Note saved'); refetch() }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(null) }
  }
  if (!items.length) return <EmptyState title="No feedback yet" hint="User ideas, bug reports and questions will appear here." />
  return (
    <div className="space-y-3">
      {items.map((f) => (
        <Card key={f.id} className="rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{f.kind}</Badge>
                  <Badge variant="outline">{f.topic}</Badge>
                  <Badge className={f.status === 'DONE' ? 'bg-primary/10 text-primary border-primary/20' : ''} variant="outline">{f.status}</Badge>
                </div>
                <p className="text-sm mt-2 whitespace-pre-wrap break-words">{f.message}</p>
                <div className="text-[11px] text-muted-foreground mt-2 space-y-0.5">
                  <div>{f.user?.name || f.name || 'Guest'} {f.user?.email || f.email ? `· ${f.user?.email || f.email}` : ''}</div>
                  <div>{new Date(f.createdAt).toLocaleString()} {f.page ? `· ${f.page}` : ''} {f.appVersion ? `· v${f.appVersion}` : ''}</div>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {['OPEN','IN_REVIEW','PLANNED','DONE','DECLINED'].map((s) => (
                <Button key={s} size="sm" variant={f.status===s ? 'default' : 'outline'} disabled={busy===f.id} onClick={() => setStatus(f.id, s)}>{s.replace('_',' ')}</Button>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input defaultValue={f.adminNote ?? ''} placeholder="Admin note (internal)" onBlur={(e) => { if (e.target.value !== (f.adminNote ?? '')) void saveNote(f.id, e.target.value) }} />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function ActivityPanel({ data }: { data: Activity }) {
  const [section, setSection] = useState<keyof Activity['counts']>('posts')
  const sections: { key: keyof Activity['counts']; label: string }[] = [
    { key: 'posts', label: 'Posts' }, { key: 'comments', label: 'Comments' }, { key: 'likes', label: 'Likes' },
    { key: 'feedback', label: 'Feedback' }, { key: 'users', label: 'Members' }, { key: 'quizzes', label: 'Quizzes' },
    { key: 'lessons', label: 'Lessons' }, { key: 'classes', label: 'Live classes' }, { key: 'focus', label: 'Hifz focus' }, { key: 'audit', label: 'Audit' },
  ]
  const show = (v: unknown, max = 220) => {
    const s = typeof v === 'string' ? v : JSON.stringify(v)
    return s.length > max ? `${s.slice(0, max)}…` : s
  }
  const who = (u?: { name?: string | null; email?: string } | null) => u ? `${u.name || 'Unnamed'} · ${u.email}` : 'Guest'
  const when = (d: string) => new Date(d).toLocaleString()
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {sections.map((s) => (
          <button key={s.key} onClick={() => setSection(s.key)} className={`rounded-xl border p-2.5 text-left ${section===s.key ? 'border-primary bg-primary/5' : 'hover:bg-muted/40'}`}>
            <div className="text-lg font-semibold text-primary">{data.counts[s.key] ?? 0}</div>
            <div className="text-[11px] text-muted-foreground">{s.label}</div>
          </button>
        ))}
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1 scroll-elegant">
        {sections.map((s) => <button key={s.key} onClick={() => setSection(s.key)} className={`rounded-full px-3 py-1.5 text-xs whitespace-nowrap ${section===s.key ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted/50'}`}>{s.label}</button>)}
      </div>
      <Card className="rounded-2xl"><CardContent className="p-3 space-y-2">
        {section === 'posts' && data.posts.map((p) => <ActivityRow key={p.id} time={when(p.createdAt)} title={`${p.kind} · ${p.status} · ${who(p.user)}`} body={p.body} />)}
        {section === 'comments' && data.comments.map((c) => <ActivityRow key={c.id} time={when(c.createdAt)} title={`${c.kind} on “${show(c.post.body, 60)}” · ${who(c.user)}`} body={c.body} />)}
        {section === 'likes' && data.likes.map((l) => <ActivityRow key={l.id} time={when(l.createdAt)} title={`Like · ${who(l.user)}`} body={`on “${show(l.post.body, 100)}”`} />)}
        {section === 'feedback' && data.feedback.map((f) => <ActivityRow key={f.id} time={when(f.createdAt)} title={`${f.kind}/${f.topic} · ${f.status} · ${who(f.user || (f.name ? { name: f.name, email: f.email || '' } : null))}`} body={f.message} />)}
        {section === 'users' && data.users.map((u) => <ActivityRow key={u.id} time={when(u.createdAt)} title={`${u.role}${u.isSuperAdmin ? ' · SUPER ADMIN' : ''} · ${u.email}`} body={`${u.name || 'Unnamed'} · ${u.teacherStatus} · ${u.memberTier} · ${u.status}`} />)}
        {section === 'quizzes' && data.quizzes.map((q) => <ActivityRow key={q.id} time={when(q.createdAt)} title={`Quiz ${q.kind} · ${q.scope} · ${who(q.user)}`} body={`${q.correct}/${q.total} correct · ${(q.accuracy * 100).toFixed(0)}%`} />)}
        {section === 'lessons' && data.lessons.map((l) => <ActivityRow key={l.id} time={when(l.completedAt)} title={`${l.lessonKey} · ${who(l.user)}`} body={`Score ${l.score}`} />)}
        {section === 'classes' && data.classes.map((c) => <ActivityRow key={c.id} time={when(c.createdAt)} title={`${c.title} · ${c.status} · ${c.hostName || 'unknown host'}`} body={c.startsAt ? `Starts ${when(c.startsAt)}` : 'Unscheduled'} />)}
        {section === 'focus' && data.focus.map((f) => <ActivityRow key={f.id} time={when(f.updatedAt)} title={`Hifz focus · user ${f.userId} · step ${f.currentIndex + 1}`} body={`Started ${when(f.startedAt)}${f.clearReason ? ` · cleared: ${f.clearReason}` : ''}`} />)}
        {section === 'audit' && data.audit.map((a) => <ActivityRow key={a.id} time={when(a.createdAt)} title={`${a.action} · ${a.entity}${a.entityId ? ` · ${a.entityId}` : ''}`} body={`${a.actorEmail || 'system'} · ${show(a.metaJson)}`} />)}
        {(data.counts[section] ?? 0) === 0 && <EmptyState title="Nothing recorded yet" />}
      </CardContent></Card>
    </div>
  )
}

function ActivityRow({ time, title, body }: { time: string; title: string; body: string }) {
  return (
    <div className="rounded-xl border px-3 py-2.5 text-xs">
      <div className="flex items-start justify-between gap-2"><div className="font-medium break-words">{title}</div><div className="text-[10px] text-muted-foreground shrink-0">{time}</div></div>
      <div className="text-muted-foreground mt-1 break-words whitespace-pre-wrap">{body}</div>
    </div>
  )
}
