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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { CertificateArtwork, type CertificateArtData } from '../CertificateArtwork'

type Settings = {
  features: { community: boolean; communityEmbeds: boolean; uploads: boolean; adsEnabled: boolean; liveClasses: boolean; leaderboardAds: boolean; [key: string]: boolean }
  limits: { maxUploadMb: number; maxPostHours: number; maxActiveUploadsPerUser: number; feedAdEveryNPosts: number }
  contact: { superAdminEmail: string }
  certificate?: { enabled: boolean; orgName: string; ceoName: string; ceoTitle: string; signerName: string; signerTitle: string; signatureUrl: string; footerNote: string }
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

const TABS = ['Settings', 'Certificate', 'Announcements', 'Users', 'Admins', 'Reciters 🎙', 'Activity', 'Feedback', 'Sponsored ads', 'Live classes', 'Requests', 'Storage'] as const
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
  const reciters = useApiData<{ reciters: any[] }>(user?.isSuperAdmin && tab === 'Reciters 🎙' ? '/admin/reciters' : null)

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
        <QuickAction label="Certificate 🏅" hint="CEO & signature" active={tab==='Certificate'} onClick={() => setTab('Certificate')} />
        <QuickAction label="Announcements 📢" hint="Pin a message" active={tab==='Announcements'} onClick={() => setTab('Announcements')} />
        <QuickAction label="Users" hint="Roles, teachers, badges" active={tab==='Users'} onClick={() => setTab('Users')} />
        <QuickAction label="Activity" hint="All interactions" active={tab==='Activity'} onClick={() => setTab('Activity')} />
        <QuickAction label="Feedback" hint="Inbox & status" active={tab==='Feedback'} onClick={() => setTab('Feedback')} />
        <QuickAction label="Requests" hint="Quota & upgrades" active={tab==='Requests'} onClick={() => setTab('Requests')} />
        {user.isSuperAdmin && <QuickAction label="Admins" hint="Create & remove admins" active={tab==='Admins'} onClick={() => setTab('Admins')} />}
        {user.isSuperAdmin && <QuickAction label="Reciters 🎙" hint="Add reciters & audio links" active={tab==='Reciters 🎙'} onClick={() => setTab('Reciters 🎙')} />}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 scroll-elegant">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full px-3 py-2 text-xs whitespace-nowrap min-h-[36px] ${tab === t ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted/50 bg-background'}`}>{t}</button>
        ))}
      </div>

      {tab === 'Settings' && (settings.loading ? <Spinner /> : settings.data ? <SettingsPanel s={settings.data.settings} refetch={settings.refetch} isSuper={!!user.isSuperAdmin} /> : null)}
      {tab === 'Certificate' && (settings.loading ? <Spinner /> : settings.data ? <CertificatePanel settings={settings.data.settings} isSuper={!!user.isSuperAdmin} onSaved={settings.refetch} /> : null)}
      {tab === 'Announcements' && <AnnouncementsPanel />}
      {tab === 'Users' && (users.loading ? <Spinner /> : <UsersPanel users={users.data?.users ?? []} refetch={users.refetch} isSuper={!!user.isSuperAdmin} me={user} />)}
      {tab === 'Admins' && (admins.loading ? <Spinner /> : <AdminPanel admins={admins.data?.admins ?? []} me={user} refetch={admins.refetch} />)}
      {tab === 'Reciters 🎙' && (reciters.loading ? <Spinner /> : <RecitersPanel reciters={reciters.data?.reciters ?? []} refetch={reciters.refetch} />)}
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

function CertificatePanel({ settings, isSuper, onSaved }: { settings: Settings; isSuper: boolean; onSaved: () => void }) {
  const cert = (settings as any).certificate || { enabled: true, orgName: 'Qareen', ceoName: '', ceoTitle: 'CEO', signerName: '', signerTitle: 'Director', signatureUrl: '', footerNote: '' }
  const [draft, setDraft] = useState(cert)
  const [saving, setSaving] = useState(false)
  const [previewKind, setPreviewKind] = useState<'SURAH' | 'JUZ' | 'QURAN'>('SURAH')
  async function save() {
    setSaving(true)
    try {
      await apiPatch('/admin/settings', { settings: { ...settings, certificate: draft } })
      toast.success('Certificate settings saved')
      onSaved()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed to save') } finally { setSaving(false) }
  }
  async function onSigFile(file: File | null) {
    if (!file) return
    if (file.size > 400_000) { toast.error('Signature image should be under 400KB'); return }
    const reader = new FileReader()
    reader.onload = () => setDraft({ ...draft, signatureUrl: String(reader.result || '') })
    reader.readAsDataURL(file)
  }
  const previewData: CertificateArtData = {
    kind: previewKind,
    title: previewKind === 'SURAH' ? 'Surah Al-Mulk' : previewKind === 'JUZ' ? 'Juz 30' : "The Noble Qur'an",
    subtitle:
      previewKind === 'SURAH'
        ? 'The Sovereignty · 30 ayat · Complete Hifz'
        : previewKind === 'JUZ'
          ? 'Complete memorization of Juz 30'
          : "Complete memorization of the entire Qur'an · 114 surahs · 6,236 ayat",
    arabicTitle: previewKind === 'SURAH' ? 'سُورَةُ المُلْك' : previewKind === 'JUZ' ? 'الجُزْءُ ٣٠' : 'القرآن الكريم',
    recipientName: 'Learner Name',
    serial: previewKind === 'SURAH' ? 'QRH-S-2026-PREVIEW' : previewKind === 'JUZ' ? 'QRH-J-2026-PREVIEW' : 'QRH-Q-2026-PREVIEW',
    issuedAt: new Date().toISOString(),
    orgName: draft.orgName || 'Qareen',
    ceoName: draft.ceoName || 'CEO Name',
    ceoTitle: draft.ceoTitle || 'CEO',
    signerName: draft.signerName || '',
    signerTitle: draft.signerTitle || '',
    signatureUrl: draft.signatureUrl || '',
    footerNote: draft.footerNote || "Awarded for sincere dedication to the Holy Qur'an.",
  }
  const TIERS: { key: 'SURAH' | 'JUZ' | 'QURAN'; label: string; hint: string }[] = [
    { key: 'SURAH', label: '🌿 Surah', hint: 'Ivory & emerald' },
    { key: 'JUZ', label: '✧ Juz', hint: 'Midnight blue & gold rosette' },
    { key: 'QURAN', label: '۞ Whole Qur’an', hint: 'Emerald-black & illuminated gold' },
  ]
  return (
    <div className="space-y-4">
      <Card className="rounded-2xl">
        <CardHeader><CardTitle className="text-base">🏅 Certificate control (super admin)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border p-3">
            <div><div className="text-sm font-medium">Certificates enabled</div><div className="text-xs text-muted-foreground">Awarded only for Hifz completion (surah, juz, whole Qur’an). Reading rewards stay in-app.</div></div>
            <Switch checked={!!draft.enabled} onCheckedChange={(v) => setDraft({ ...draft, enabled: v })} disabled={!isSuper} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Label className="text-xs">Organisation name <Input value={draft.orgName || ''} onChange={(e) => setDraft({ ...draft, orgName: e.target.value })} disabled={!isSuper} /></Label>
            <Label className="text-xs">Footer note <Input value={draft.footerNote || ''} onChange={(e) => setDraft({ ...draft, footerNote: e.target.value })} disabled={!isSuper} /></Label>
            <Label className="text-xs">CEO / lead name <Input value={draft.ceoName || ''} onChange={(e) => setDraft({ ...draft, ceoName: e.target.value })} disabled={!isSuper} placeholder="Name shown on certificate" /></Label>
            <Label className="text-xs">CEO title <Input value={draft.ceoTitle || ''} onChange={(e) => setDraft({ ...draft, ceoTitle: e.target.value })} disabled={!isSuper} placeholder="CEO" /></Label>
            <Label className="text-xs">Signer name (optional) <Input value={draft.signerName || ''} onChange={(e) => setDraft({ ...draft, signerName: e.target.value })} disabled={!isSuper} /></Label>
            <Label className="text-xs">Signer title <Input value={draft.signerTitle || ''} onChange={(e) => setDraft({ ...draft, signerTitle: e.target.value })} disabled={!isSuper} /></Label>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Signature image URL / data</Label>
            <Input value={draft.signatureUrl || ''} onChange={(e) => setDraft({ ...draft, signatureUrl: e.target.value })} disabled={!isSuper} placeholder="https://... or upload below" />
            {isSuper && <input type="file" accept="image/*" className="text-xs" onChange={(e) => onSigFile(e.target.files?.[0] || null)} />}
            {draft.signatureUrl && <div className="rounded-xl border bg-white p-3 inline-block"><img src={draft.signatureUrl} alt="Signature preview" className="h-16 object-contain" /></div>}
          </div>
          {isSuper && <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save certificate settings'}</Button>}
        </CardContent>
      </Card>

      <Card className="rounded-2xl overflow-hidden border-gold/30">
        <CardHeader>
          <CardTitle className="text-base">Preview all certificate tiers</CardTitle>
          <p className="text-xs text-muted-foreground">Each Hifz tier has its own design. The saved branding, signature and footer are snapshotted when a certificate is issued.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-2">
            {TIERS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setPreviewKind(t.key)}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors min-h-[52px] ${previewKind === t.key ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted/50'}`}
              >
                <div className="text-sm font-medium">{t.label}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">{t.hint}</div>
              </button>
            ))}
          </div>
          <div className="rounded-2xl overflow-hidden border border-gold/30 shadow-sm bg-white">
            <CertificateArtwork data={previewData} />
          </div>
          <p className="text-[11px] text-muted-foreground text-center">
            Previewing: {TIERS.find((t) => t.key === previewKind)?.label}. Learners see this design in their certificate wallet with print/PDF, PNG download and share.
          </p>
        </CardContent>
      </Card>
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

function UsersPanel({ users, refetch, isSuper, me }: { users: any[]; refetch: () => void; isSuper: boolean; me: User | null }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'ADMIN' | 'TEACHER'>('ALL')
  const [create, setCreate] = useState({ email: '', password: '', name: '', role: 'USER', isSuperAdmin: false, memberTier: 'STANDARD' })
  const [creating, setCreating] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<any>(null)
  async function createUser() {
    setCreating(true)
    try {
      const res = await apiPost<{ credentials: { email: string; password: string } }>('/admin/users/create', create)
      toast.success(`Account created — login: ${res.credentials.email} / ${res.credentials.password}`)
      setCreate({ email: '', password: '', name: '', role: 'USER', isSuperAdmin: false, memberTier: 'STANDARD' })
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setCreating(false) }
  }
  async function save(user: any, patch: Record<string, unknown>) {
    setBusy(user.id + JSON.stringify(patch))
    try { await apiPatch('/admin/users', { id: user.id, ...patch }); toast.success('User updated'); refetch() }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(null) }
  }
  async function resetFocus(userId: string) {
    setBusy(userId + 'focus')
    try { await apiPost('/admin/hifz-focus/reset', { userId, reason: 'Admin/support reset from control center' }); toast.success('Active Hifz focus session reset') }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(null) }
  }
  async function deleteUser(target: any) {
    setBusy(target.id + 'delete')
    try {
      await apiDelete(`/admin/users/${target.id}`)
      toast.success(`${target.name || target.email} and all their data were permanently deleted (audit-logged)`)
      setConfirmDelete(null)
      refetch()
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setBusy(null) }
  }
  const filtered = users.filter((u: any) => {
    const hay = `${u.name || ''} ${u.email} ${u.role} ${u.status}`.toLowerCase()
    if (q && !hay.includes(q.toLowerCase())) return false
    if (filter === 'ACTIVE') return u.status === 'ACTIVE'
    if (filter === 'SUSPENDED') return u.status !== 'ACTIVE'
    if (filter === 'ADMIN') return u.role === 'ADMIN' || u.isSuperAdmin
    if (filter === 'TEACHER') return u.teacherStatus === 'APPROVED' || u.teacherStatus === 'PENDING'
    return true
  })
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
                <option value="STANDARD">STANDARD</option><option value="UPGRADED">UPGRADED</option>
              </select>
            </Label>
            <div className="flex items-center gap-2 pt-6"><Switch checked={create.isSuperAdmin} onCheckedChange={(v) => setCreate({ ...create, isSuperAdmin: v })} /><span className="text-xs">Make super admin</span></div>
            <div className="sm:col-span-2"><Button onClick={createUser} disabled={creating || !create.email || create.password.length < 8}>{creating ? 'Creating…' : 'Create account & show login details'}</Button></div>
          </CardContent>
        </Card>
      )}
      <Card className="rounded-2xl">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email…" />
            <select className="rounded-md border bg-background p-2 text-sm" value={filter} onChange={(e) => setFilter(e.target.value as any)}>
              <option value="ALL">All users</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended/other</option>
              <option value="ADMIN">Admins</option>
              <option value="TEACHER">Teachers</option>
            </select>
          </div>
          <div className="text-xs text-muted-foreground">{filtered.length} shown · {users.length} loaded. Super admin can edit, activate, deactivate, upgrade, make teachers/admins, and permanently delete users.</div>
        </CardContent>
      </Card>
      {filtered.length === 0 && <EmptyState icon="👥" title="No users found" />}
      {filtered.map((u: any) => (
        <Card key={u.id} className="rounded-2xl">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium text-sm break-words">{u.name || 'Unnamed'} {u.isSuperAdmin && <Badge className="ml-1 bg-gold/20 text-gold-foreground border-gold/40">super admin</Badge>}</div>
                <div className="text-xs text-muted-foreground break-all">{u.email}</div>
                <div className="text-[11px] text-muted-foreground mt-1">Joined {new Date(u.createdAt).toLocaleDateString()} · updated {new Date(u.updatedAt).toLocaleDateString()}</div>
              </div>
              <Badge variant={u.status === 'ACTIVE' ? 'secondary' : 'destructive'}>{u.status}</Badge>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <Badge variant="outline">{u.role}</Badge>
              <Badge variant="outline">{u.memberTier || 'FREE'}</Badge>
              <Badge variant="outline">teacher: {u.teacherStatus || 'NONE'}</Badge>
            </div>
            {isSuper && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => { const name = prompt('Name', u.name || ''); if (name !== null) save(u, { name }) }}>Edit name</Button>
                {u.status !== 'ACTIVE' ? (
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => save(u, { status: 'ACTIVE' })}>Activate</Button>
                ) : (
                  <Button size="sm" variant="outline" className="text-destructive" disabled={!!busy || u.isSuperAdmin} onClick={() => { if (confirm(`Deactivate ${u.email}?`)) save(u, { status: 'SUSPENDED' }) }}>Deactivate</Button>
                )}
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => save(u, { memberTier: u.memberTier === 'UPGRADED' ? 'STANDARD' : 'UPGRADED' })}>{u.memberTier === 'UPGRADED' ? 'Set STANDARD' : '⭐ Upgrade'}</Button>
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => save(u, { role: u.role === 'ADMIN' ? 'LEARNER' : 'ADMIN' })}>{u.role === 'ADMIN' ? 'Remove admin' : 'Make admin'}</Button>
                {u.id !== me?.id && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => { if (confirm(`${u.isSuperAdmin ? 'Remove super admin from' : 'Grant super admin to'} ${u.email}?`)) save(u, { isSuperAdmin: !u.isSuperAdmin, role: u.isSuperAdmin ? undefined : 'ADMIN' }) }}>{u.isSuperAdmin ? 'Remove super admin' : 'Make super admin'}</Button>}
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => save(u, { teacherStatus: u.teacherStatus === 'APPROVED' ? 'NONE' : 'APPROVED' })}>{u.teacherStatus === 'APPROVED' ? 'Remove teacher' : 'Make teacher'}</Button>
                {u.teacherStatus === 'PENDING' && <Button size="sm" variant="outline" disabled={!!busy} onClick={() => save(u, { teacherStatus: 'REJECTED', teacherReviewNote: 'Reviewed by super admin' })}>Reject teacher</Button>}
                <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => resetFocus(u.id)}>Reset Hifz focus</Button>
                {u.id !== me?.id && !u.isSuperAdmin && (
                  <Button size="sm" variant="destructive" disabled={!!busy} onClick={() => setConfirmDelete(u)}>Delete user</Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      ))}
      <Dialog open={!!confirmDelete} onOpenChange={(v) => !v && setConfirmDelete(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Delete this user permanently?</DialogTitle>
            <DialogDescription className="text-xs">
              {confirmDelete?.name || confirmDelete?.email} ({confirmDelete?.email}) and all of their learning data, posts, and recordings will be erased for good. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="destructive" disabled={!!busy} onClick={() => deleteUser(confirmDelete)}>Delete forever</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

function AnnouncementsPanel() {
  const announcements = useApiData<{ posts: { id: string; body: string; createdAt: string; user?: { name?: string | null } | null }[] }>('/community/posts?announcementsOnly=1')
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  async function post() {
    if (!body.trim()) return
    setSaving(true)
    try { await apiPost('/community/posts', { body: body.trim(), kind: 'announcement' }); toast.success('Announcement pinned to the dashboard'); setBody(''); announcements.refetch() }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') } finally { setSaving(false) }
  }
  async function remove(id: string) {
    if (!confirm('Remove this pinned announcement?')) return
    try { await apiDelete(`/community/posts/${id}`); toast.success('Announcement removed'); announcements.refetch() }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed') }
  }
  return (
    <div className="space-y-3">
      <Card className="rounded-2xl"><CardContent className="p-4 space-y-3">
        <div className="text-sm font-medium">📢 Pin a dashboard announcement</div>
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a short message for all learners…" maxLength={1000} />
        <Button onClick={post} disabled={saving || !body.trim()}>{saving ? 'Pinning…' : 'Pin announcement'}</Button>
      </CardContent></Card>
      {(announcements.data?.posts ?? []).map((p) => (
        <Card key={p.id} className="rounded-2xl"><CardContent className="p-4 flex items-start justify-between gap-3">
          <div><div className="text-sm whitespace-pre-wrap">{p.body}</div><div className="text-[11px] text-muted-foreground mt-1">{new Date(p.createdAt).toLocaleString()}</div></div>
          <Button size="sm" variant="ghost" className="text-destructive shrink-0" onClick={() => remove(p.id)}>Remove</Button>
        </CardContent></Card>
      ))}
      {announcements.data && announcements.data.posts.length === 0 && <EmptyState icon="📢" title="No pinned announcements" />}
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

type CustomTrack = { id: string; title: string; surahId: number | null; ayahNumber: number | null; audioUrl: string | null; storagePath: string | null; sourceUrl: string | null; durationSec: number | null }
type CustomReciter = { id: string; name: string; nameArabic: string | null; style: string; riwayah: string; country: string | null; source: string; level: string; urlTemplate: string | null; attribution: string | null; sourceUrl: string | null; isActive: boolean; recitations: CustomTrack[] }

/** Super-admin reciter & recitation manager: direct audio links, podcast RSS feeds, uploads. */
function RecitersPanel({ reciters, refetch }: { reciters: CustomReciter[]; refetch: () => void }) {
  const [mode, setMode] = useState<'link' | 'podcast' | 'upload'>('link')
  const [name, setName] = useState('')
  const [nameArabic, setNameArabic] = useState('')
  const [style, setStyle] = useState('Murattal')
  const [riwayah, setRiwayah] = useState('Hafs')
  const [country, setCountry] = useState('')
  const [attribution, setAttribution] = useState('')
  const [urlTemplate, setUrlTemplate] = useState('')
  const [audioUrl, setAudioUrl] = useState('')
  const [trackTitle, setTrackTitle] = useState('')
  const [surahId, setSurahId] = useState('')
  const [ayahNumber, setAyahNumber] = useState('')
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [feedUrl, setFeedUrl] = useState('')
  const [feedTitle, setFeedTitle] = useState<string | null>(null)
  const [episodes, setEpisodes] = useState<{ title: string; audioUrl: string; sourceUrl: string | null; episodeGuid: string | null; durationSec: number | null }[]>([])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [addToId, setAddToId] = useState('')

  async function fetchFeed() {
    setBusy(true)
    try {
      const res = await apiPost<{ title: string | null; episodes: typeof episodes }>('/admin/reciters', { action: 'preview-feed', url: feedUrl })
      setFeedTitle(res.title)
      setEpisodes(res.episodes || [])
      setPicked(new Set((res.episodes || []).map((_, i) => i)))
      toast.success(`Found ${res.episodes?.length ?? 0} playable episodes`)
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not read feed') }
    finally { setBusy(false) }
  }

  async function createReciter(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      if (mode === 'podcast') {
        if (!name.trim() || !episodes.length) throw new Error('Add a reciter name and fetch podcast episodes first')
        const chosen = episodes.filter((_, i) => picked.has(i)).map((ep) => ({ ...ep, title: ep.title || 'Episode' }))
        if (!chosen.length) throw new Error('Select at least one episode')
        await apiPost('/admin/reciters', {
          name: name.trim(), nameArabic: nameArabic.trim() || undefined, style, riwayah,
          country: country.trim() || undefined, attribution: attribution.trim() || undefined,
          source: 'podcast', level: 'track', sourceUrl: feedUrl, recitations: chosen,
        })
      } else if (mode === 'upload') {
        if (!name.trim()) throw new Error('Enter a reciter name')
        if (!audioFile && !audioUrl.trim()) throw new Error('Choose an audio file or paste a direct audio link')
        const form = new FormData()
        form.append('name', name.trim())
        form.append('nameArabic', nameArabic.trim())
        form.append('style', style)
        form.append('riwayah', riwayah)
        form.append('country', country.trim())
        form.append('attribution', attribution.trim())
        form.append('trackTitle', trackTitle.trim() || name.trim())
        if (surahId) form.append('surahId', surahId)
        if (ayahNumber) form.append('ayahNumber', ayahNumber)
        if (audioUrl.trim()) form.append('audioUrl', audioUrl.trim())
        if (audioFile) form.append('audioFile', audioFile)
        const res = await fetch('/api/admin/reciters', { method: 'POST', body: form, credentials: 'same-origin' })
        const json = await res.json()
        if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not create reciter')
      } else {
        if (!name.trim()) throw new Error('Enter a reciter name')
        if (!urlTemplate.trim() && !audioUrl.trim()) throw new Error('Add an SSS/AAA URL template or a direct audio link (.mp3/.m4a/.ogg/.wav)')
        const recitations = audioUrl.trim() ? [{ title: trackTitle.trim() || name.trim(), audioUrl: audioUrl.trim(), surahId: surahId ? Number(surahId) : null, ayahNumber: ayahNumber ? Number(ayahNumber) : null }] : []
        await apiPost('/admin/reciters', {
          name: name.trim(), nameArabic: nameArabic.trim() || undefined, style, riwayah,
          country: country.trim() || undefined, attribution: attribution.trim() || undefined,
          urlTemplate: urlTemplate.trim() || undefined, level: urlTemplate.includes('AAA') ? 'ayah' : urlTemplate ? 'surah' : 'track',
          recitations,
        })
      }
      toast.success('Reciter added — available now in the Recitation Library 🎉')
      setName(''); setNameArabic(''); setUrlTemplate(''); setAudioUrl(''); setTrackTitle(''); setSurahId(''); setAyahNumber('')
      setAudioFile(null); setFeedUrl(''); setEpisodes([]); setFeedTitle(null); setPicked(new Set())
      refetch()
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not add reciter') }
    finally { setBusy(false) }
  }

  async function addTrack(e: React.FormEvent) {
    e.preventDefault()
    if (!addToId) return
    setBusy(true)
    try {
      const form = new FormData()
      form.append('title', trackTitle.trim())
      if (surahId) form.append('surahId', surahId)
      if (ayahNumber) form.append('ayahNumber', ayahNumber)
      if (audioUrl.trim()) form.append('audioUrl', audioUrl.trim())
      if (audioFile) form.append('audioFile', audioFile)
      const res = await fetch(`/api/admin/reciters/${addToId}/tracks`, { method: 'POST', body: form, credentials: 'same-origin' })
      const json = await res.json()
      if (!res.ok || !json?.ok) throw new Error(json?.error || 'Could not add recitation')
      toast.success('Recitation added')
      setTrackTitle(''); setAudioUrl(''); setAudioFile(null); setSurahId(''); setAyahNumber('')
      refetch()
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not add recitation') }
    finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl"><CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-base font-semibold">Add a reciter &amp; recitations 🎙</h2>
            <p className="text-xs text-muted-foreground">Direct .mp3/.m4a/.ogg/.wav links, podcast RSS feeds (episodes imported automatically), SSS/AAA surah templates, or audio uploads. Appears for everyone in Recitation Library and the player.</p>
          </div>
          <Badge variant="outline" className="border-primary text-primary">Super admin</Badge>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {(['link', 'podcast', 'upload'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`rounded-full px-3 py-1.5 text-xs ${mode === m ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted/50'}`}>
              {m === 'link' ? '🔗 Audio link / SSS template' : m === 'podcast' ? '🎧 Podcast RSS feed' : '⬆️ Upload audio'}
            </button>
          ))}
        </div>
        <form onSubmit={createReciter} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <div className="space-y-1"><Label>Reciter name *</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sheikh Muhammad Siddiq" /></div>
            <div className="space-y-1"><Label>Arabic name</Label><Input value={nameArabic} onChange={(e) => setNameArabic(e.target.value)} dir="rtl" placeholder="الشيخ محمد صديق" /></div>
            <div className="space-y-1"><Label>Style</Label><Input value={style} onChange={(e) => setStyle(e.target.value)} placeholder="Murattal / Mujawwad" /></div>
            <div className="space-y-1"><Label>Riwayah</Label><Input value={riwayah} onChange={(e) => setRiwayah(e.target.value)} placeholder="Hafs / Warsh" /></div>
            <div className="space-y-1"><Label>Country</Label><Input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Egypt" /></div>
            <div className="space-y-1"><Label>Attribution / credit</Label><Input value={attribution} onChange={(e) => setAttribution(e.target.value)} placeholder="Audio credit / source" /></div>
          </div>

          {mode === 'link' && (
            <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
              <div className="space-y-1"><Label>Surah/ayah URL template (uses SSS = surah, AAA = ayah)</Label>
                <Input value={urlTemplate} onChange={(e) => setUrlTemplate(e.target.value)} placeholder="https://example.com/reciter/SSS.mp3 or .../SSSAAA.mp3" />
                <p className="text-[10px] text-muted-foreground">SSS is replaced with 001–114; AAA with 001–286. Use this for a full Qur'an or surah collection.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1"><Label>Or a single direct audio link</Label><Input value={audioUrl} onChange={(e) => setAudioUrl(e.target.value)} placeholder="https://.../recitation.mp3" /></div>
                <div className="space-y-1"><Label>Recitation title</Label><Input value={trackTitle} onChange={(e) => setTrackTitle(e.target.value)} placeholder="Surah Al-Fatihah" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label>Surah (optional)</Label><Input type="number" min={1} max={114} value={surahId} onChange={(e) => setSurahId(e.target.value)} placeholder="e.g. 1" /></div>
                <div className="space-y-1"><Label>Ayah (optional)</Label><Input type="number" min={1} max={300} value={ayahNumber} onChange={(e) => setAyahNumber(e.target.value)} placeholder="e.g. 1" /></div>
              </div>
            </div>
          )}

          {mode === 'podcast' && (
            <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
              <div className="flex gap-2 items-end">
                <div className="space-y-1 flex-1"><Label>Podcast / RSS feed URL (.xml or /feed)</Label>
                  <Input value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} placeholder="https://example.com/podcast/feed.xml" /></div>
                <Button type="button" variant="outline" disabled={busy || !feedUrl.trim()} onClick={fetchFeed}>Fetch episodes</Button>
              </div>
              {feedTitle && <p className="text-xs font-medium">📻 {feedTitle} · {episodes.length} playable episodes</p>}
              {episodes.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-lg border bg-background p-2 space-y-1">
                  {episodes.map((ep, i) => (
                    <label key={i} className="flex items-center gap-2 text-xs p-1 hover:bg-muted/40 rounded">
                      <input type="checkbox" checked={picked.has(i)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })} />
                      <span className="truncate flex-1">{ep.title}</span>
                      {ep.durationSec && <span className="text-[10px] text-muted-foreground">{Math.round(ep.durationSec / 60)}m</span>}
                    </label>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-muted-foreground">Spotify/Apple/YouTube pages do not expose direct audio — use the podcast's RSS feed URL instead.</p>
            </div>
          )}

          {mode === 'upload' && (
            <div className="space-y-2 rounded-xl border bg-muted/30 p-3">
              <div className="space-y-1"><Label>Recitation title</Label><Input value={trackTitle} onChange={(e) => setTrackTitle(e.target.value)} placeholder="Surah Al-Baqarah · verse 255" /></div>
              <div className="space-y-1"><Label>Upload audio file (max 20 MB)</Label><Input type="file" accept="audio/*" onChange={(e) => setAudioFile(e.target.files?.[0] || null)} /></div>
              <div className="space-y-1"><Label>Or a direct audio link</Label><Input value={audioUrl} onChange={(e) => setAudioUrl(e.target.value)} placeholder="https://.../recitation.mp3" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label>Surah (optional)</Label><Input type="number" min={1} max={114} value={surahId} onChange={(e) => setSurahId(e.target.value)} /></div>
                <div className="space-y-1"><Label>Ayah (optional)</Label><Input type="number" min={1} max={300} value={ayahNumber} onChange={(e) => setAyahNumber(e.target.value)} /></div>
              </div>
            </div>
          )}

          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add reciter to the app'}</Button>
        </form>
      </CardContent></Card>

      <Card className="rounded-2xl"><CardContent className="p-4 space-y-3">
        <h2 className="text-base font-semibold">Manage custom reciters ({reciters.length})</h2>
        {reciters.length === 0 && <p className="text-xs text-muted-foreground">No custom reciters yet. Add one above to make it available to all learners.</p>}
        {reciters.map((r) => (
          <div key={r.id} className="rounded-xl border p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-medium">{r.name} {r.nameArabic && <span className="quran-text font-scheherazade text-lg ml-1">{r.nameArabic}</span>}</div>
                <div className="text-[11px] text-muted-foreground">{r.style} · {r.riwayah} · {r.source === 'podcast' ? 'Podcast' : 'Custom'} · {r.recitations?.length ?? 0} recitations {r.urlTemplate ? '· SSS/AAA template' : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={r.isActive ? 'border-primary text-primary' : 'text-muted-foreground'}>{r.isActive ? 'Active' : 'Hidden'}</Badge>
                <Button size="sm" variant="outline" onClick={async () => {
                  await apiPatch(`/admin/reciters/${r.id}`, { isActive: !r.isActive }); refetch()
                }}>{r.isActive ? 'Deactivate' : 'Activate'}</Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => {
                  if (!confirm(`Delete ${r.name} and all its recitations?`)) return
                  await apiDelete(`/admin/reciters/${r.id}`); refetch(); toast.success('Reciter removed')
                }}>Delete</Button>
              </div>
            </div>
            {r.urlTemplate && <p className="text-[10px] text-muted-foreground break-all">Template: {r.urlTemplate}</p>}
            <div className="space-y-1">
              {(r.recitations ?? []).slice(0, 12).map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 px-2 py-1 text-[11px]">
                  <span className="truncate">▶ {t.title} {t.surahId ? `(${t.surahId}${t.ayahNumber ? `:${t.ayahNumber}` : ''})` : ''}</span>
                  <button className="text-destructive shrink-0" onClick={async () => {
                    await apiDelete(`/admin/reciters/${r.id}/tracks?trackId=${encodeURIComponent(t.id)}`); refetch()
                  }}>Remove</button>
                </div>
              ))}
              {(r.recitations?.length ?? 0) > 12 && <p className="text-[10px] text-muted-foreground">+{r.recitations.length - 12} more recitations</p>}
            </div>
            <div className="flex flex-wrap items-end gap-2 pt-1 border-t">
              <div className="space-y-1 flex-1 min-w-[160px]"><Label>Add recitation to {r.name}</Label>
                <Input value={addToId === r.id ? trackTitle : ''} onFocus={() => setAddToId(r.id)} onChange={(e) => { setAddToId(r.id); setTrackTitle(e.target.value) }} placeholder="Title (e.g. Surah Al-Kahf)" /></div>
              <div className="space-y-1 flex-1 min-w-[200px]"><Label>Direct audio link or choose file</Label>
                <Input value={addToId === r.id ? audioUrl : ''} onFocus={() => setAddToId(r.id)} onChange={(e) => { setAddToId(r.id); setAudioUrl(e.target.value) }} placeholder="https://.../audio.mp3" /></div>
              <Input type="file" accept="audio/*" className="max-w-[170px] text-xs" onFocus={() => setAddToId(r.id)} onChange={(e) => { setAddToId(r.id); setAudioFile(e.target.files?.[0] || null) }} />
              <Button size="sm" disabled={busy || addToId !== r.id} onClick={addTrack}>Add</Button>
            </div>
          </div>
        ))}
      </CardContent></Card>
    </div>
  )
}
