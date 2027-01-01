'use client'

// Community — encouragement feed, recitation sharing and leaderboard.
// Adab-first: temporary updates only (24/48h or custom ≤72h), auto-deleted from
// the database when they expire. Recitations (audio/video) attach to posts and
// viewers comment or correct strictly by the author's per-post settings.
import { useEffect, useMemo, useRef, useState } from 'react'
import { apiGet, apiPost, apiDelete, apiPatch, useApiData, ApiError } from '../api'
import { useSession } from '../store'
import { Spinner, EmptyState } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import { useRouter } from '../router'
import { ADMIN_PHONE_DISPLAY, adminWhatsAppUrl } from '@/lib/contact'
import { takePendingImage, takePendingRecitation, takePendingVerse, type PendingVerse } from '../pendingShare'
import { hrefFor } from '../router'
import { SponsoredCard } from '../SponsoredCard'
import { AnnouncementEditor } from '../AnnouncementManager'
import { broadcastAppEvent } from '@/lib/app-events'
import { postMediaUrl } from '@/lib/media-url'
import {
  DEFAULT_POST_STYLE,
  POST_BACKGROUNDS,
  POST_FONTS,
  POST_TEXT_COLORS,
  isDefaultPostStyle,
  normalizePostStyle,
  postStylePresentation,
  sanitizePostStyle,
  type PostStyle,
} from '@/lib/community-style'

// ─────────── types ───────────

export type FeedPost = {
  id: string
  body: string
  kind: 'post' | 'milestone' | 'intro' | 'announcement' | 'recitation'
  meta: Record<string, unknown>
  createdAt: string
  expiresAt: string | null
  timeLeftMs: number | null
  pinned: boolean
  status: string
  allowFeedback: 'off' | 'members' | 'teachers'
  media: { id: string; kind: 'audio' | 'video' | 'image'; mimeType: string; sizeBytes: number } | null
  embed: { url: string; provider: string | null; type: string | null; sourceUrl: string | null } | null
  commentsCount: number
  author: string
  authorRole: string
  authorIsSuperAdmin?: boolean
  authorTeacherStatus?: string
  authorMemberTier?: string
  authorId: string
  authorXp: number
  authorStreak: number
  likes: number
  likedByMe: boolean
  mine: boolean
}
export type VerseMeta = {
  surahId: number
  surahName: string
  ayahNumber: number
  arabic: string
  translation?: string
}

type FeedLimits = { maxPostHours: number; maxUploadMb: number; maxActiveUploadsPerUser: number }
type FeedData = {
  posts: FeedPost[]
  maxHoursUser: number | null
  maxUploadMb: number | null
  maxActiveUploads: number | null
  activeUploads?: number
  canPinPermanent?: boolean
  memberLimits?: FeedLimits
  embedsEnabled: boolean
  superAdminEmail: string
  admin: boolean
  superAdmin?: boolean
  viewerSignedIn?: boolean
}
type LeaderRow = { rank: number; id: string; name: string; role: string; xp: number; streak: number; ayatCovered: number; stablePassages: number }
type CommentRow = { id: string; body: string; kind: 'comment' | 'correction'; createdAt: string; author: string; authorRole: string; authorIsSuperAdmin?: boolean; authorTeacherStatus?: string; authorMemberTier?: string; authorId: string; mine: boolean }
type CommentsData = { comments: CommentRow[]; canComment: boolean; allowFeedback: string; viewerSignedIn?: boolean }
type DraftMedia = { blob: Blob; kind: 'audio' | 'video' | 'image'; mimeType: string; source: string }

const KIND_LABEL: Record<string, string> = {
  post: 'Reflection',
  milestone: 'Milestone',
  intro: 'Introduction',
  announcement: 'Announcement',
  recitation: 'Recitation',
}

const PROVIDER_LABEL: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram', x: 'X' }


function RoleBadges({ role, isSuperAdmin, teacherStatus, memberTier, size = 'sm' }: { role?: string; isSuperAdmin?: boolean; teacherStatus?: string; memberTier?: string; size?: 'sm' | 'xs' }) {
  const icons: { color: string; label: string; bg: string }[] = []
  if (isSuperAdmin) icons.push({ color: '#D4AF37', bg: 'rgba(212,175,55,0.15)', label: 'Super Admin' })
  else if (role === 'ADMIN') icons.push({ color: '#A7B0B7', bg: 'rgba(167,176,183,0.18)', label: 'Admin' })
  if (role === 'TEACHER' && teacherStatus === 'APPROVED') icons.push({ color: '#1F8F5F', bg: 'rgba(31,143,95,0.14)', label: 'Approved Teacher' })
  if (memberTier === 'UPGRADED' || isSuperAdmin || role === 'ADMIN') icons.push({ color: '#3B82F6', bg: 'rgba(59,130,246,0.14)', label: 'Upgraded member' })
  if (!icons.length) return null
  const px = size === 'xs' ? 14 : 16
  return <span className="inline-flex items-center gap-0.5 ml-1 align-middle">
    {icons.map((ic, i) => (
      <span key={i} title={ic.label} aria-label={ic.label} className="inline-flex items-center justify-center rounded-full" style={{ width: px, height: px, background: ic.bg }}>
        <svg width={px-6} height={px-6} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill={ic.color} fillOpacity="0.18" stroke={ic.color} strokeWidth="1.5" />
          <path d="M7.5 12.2l2.7 2.8 6.3-6.5" stroke={ic.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    ))}
  </span>
}
function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function timeLeft(iso: string | null, tick: number): string {
  void tick
  if (!iso) return 'pinned by admin'
  const diff = new Date(iso).getTime() - Date.now()
  if (diff <= 0) return 'expiring…'
  const m = Math.floor(diff / 60000)
  if (m < 60) return `${m}m left`
  const h = Math.floor(m / 60)
  if (h < 72) return `${h}h ${m % 60}m left`
  return `${Math.floor(h / 24)}d ${h % 24}h left`
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function fmtDurationHours(h: number): string {
  if (!Number.isFinite(h)) return '—'
  if (h >= 8760 && h % 8760 === 0) return `${h / 8760}y`
  if (h >= 48 && h % 24 === 0) return `${h / 24}d`
  return `${h}h`
}

/** re-render ticker so countdowns stay honest */
function useTick(ms = 30000): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return tick
}

function canCommentLocal(post: FeedPost, role: string): boolean {
  if (post.mine) return true
  if (post.allowFeedback === 'off') return false
  if (post.allowFeedback === 'teachers') return ['TEACHER', 'ADMIN'].includes(role)
  return true
}

// ─────────── main view ───────────

export default function Community() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const [tab, setTab] = useState<'feed' | 'leaders'>('feed')
  const [filter, setFilter] = useState<'all' | 'recitations' | 'reflections' | 'milestones'>('all')
  const feed = useApiData<FeedData>(user ? '/community/posts' : null)
  const leaders = useApiData<{ board: LeaderRow[] }>(user && tab === 'leaders' ? '/community/leaderboard' : null)
  const tick = useTick()
  // Member limits come straight from Control Center; the super admin also
  // receives explicit extra privileges (longer time, permanent pin, more slots).
  const limits = {
    maxHours: feed.data?.maxHoursUser ?? 72,
    maxUploadMb: feed.data?.maxUploadMb ?? 15,
    maxActiveUploads: feed.data?.maxActiveUploads ?? 1,
    activeUploads: feed.data?.activeUploads ?? 0,
    canPinPermanent: !!feed.data?.canPinPermanent,
    isSuper: !!feed.data?.superAdmin,
    memberLimits: feed.data?.memberLimits ?? {
      maxPostHours: feed.data?.maxHoursUser ?? 72,
      maxUploadMb: feed.data?.maxUploadMb ?? 15,
      maxActiveUploadsPerUser: feed.data?.maxActiveUploads ?? 1,
    },
  }
  const allPosts = useMemo(() => feed.data?.posts ?? [], [feed.data?.posts])
  const recitationPosts = useMemo(
    () => allPosts.filter((p) => p.kind === 'recitation' || p.media?.kind === 'audio' || p.media?.kind === 'video' || !!p.embed),
    [allPosts],
  )
  const reflectionPosts = useMemo(() => allPosts.filter((p) => p.kind === 'post'), [allPosts])
  const filteredPosts = useMemo(() => {
    if (filter === 'all') return allPosts
    if (filter === 'recitations') return recitationPosts
    if (filter === 'reflections') return reflectionPosts
    return allPosts.filter((p) => p.kind === 'milestone' || p.kind === 'intro')
  }, [allPosts, filter, recitationPosts, reflectionPosts])

  if (!user) {
    return (
      <div className="p-6 max-w-2xl mx-auto space-y-4">
        <EmptyState
          icon="🤝"
          title="The community space is for members"
          hint="To keep recitations, corrections and the leaderboard safe and private, sharing opens with a free account."
        />
        <div className="flex gap-3 justify-center">
          <Button onClick={() => navigate('/auth/signin')}>Sign in</Button>
          <Button variant="outline" onClick={() => navigate('/auth/register')}>Create account</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32 space-y-4">
      <div className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 p-5 sm:p-6 text-white shadow-sm">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-amber-300/20 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-teal-300/20 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute right-4 top-1 select-none font-scheherazade text-7xl leading-none text-white/10">سلام</div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-emerald-100/80">Qareen Community</div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Community</h1>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-emerald-50/85">
              As-salamu alaykum{user.name ? `, ${String(user.name).split(' ')[0]}` : ''} — share recitations, reflect together and receive gentle correction.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => feed.refetch()}
              disabled={feed.loading}
              className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur transition-colors hover:bg-white/20 disabled:opacity-60"
              aria-label="Refresh community feed"
            >
              ↻ Refresh
            </button>
            <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-1.5 text-[10px] text-emerald-50">
              {user.role === 'ADMIN' ? 'Admin view' : 'Member'}
            </span>
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-full border border-white/15 bg-black/15 px-2.5 py-1 backdrop-blur-sm">✨ {allPosts.length} post{allPosts.length === 1 ? '' : 's'}</span>
          <span className="rounded-full border border-white/15 bg-black/15 px-2.5 py-1 backdrop-blur-sm">🎙 {recitationPosts.length} recitation{recitationPosts.length === 1 ? '' : 's'}</span>
          <span className="rounded-full border border-white/15 bg-black/15 px-2.5 py-1 backdrop-blur-sm">📝 {reflectionPosts.length} reflection{reflectionPosts.length === 1 ? '' : 's'}</span>
          {limits.isSuper && (
            <span className="rounded-full border border-amber-200/50 bg-amber-300/20 px-2.5 py-1 text-amber-50">👑 Super admin privileges active</span>
          )}
        </div>
      </div>

      <AdabCard
        maxHours={limits.maxHours}
        memberMaxHours={limits.memberLimits.maxPostHours}
        isSuper={limits.isSuper}
        contactEmail={feed.data?.superAdminEmail ?? 'admin@skoolar.org'}
      />

      <div className="flex gap-1.5">
        <button
          onClick={() => setTab('feed')}
          className={`rounded-full px-3.5 py-1.5 text-sm ${tab === 'feed' ? 'bg-primary text-primary-foreground font-medium' : 'border text-muted-foreground hover:bg-muted/60'}`}
        >
          Feed
        </button>
        <button
          onClick={() => setTab('leaders')}
          className={`rounded-full px-3.5 py-1.5 text-sm ${tab === 'leaders' ? 'bg-primary text-primary-foreground font-medium' : 'border text-muted-foreground hover:bg-muted/60'}`}
        >
          Leaderboard
        </button>
      </div>

      {tab === 'feed' ? (
        <>
          <SponsoredCard placement="FEED" />
          <Composer
            onPosted={() => feed.refetch()}
            admin={user.role === 'ADMIN' || !!user.isSuperAdmin}
            myRole={user.role}
            maxHours={limits.maxHours}
            maxUploadMb={limits.maxUploadMb}
            maxActiveUploads={limits.maxActiveUploads}
            activeUploads={limits.activeUploads}
            canPinPermanent={limits.canPinPermanent}
            isSuperAdmin={limits.isSuper}
            memberLimits={limits.memberLimits}
            embedsEnabled={feed.data?.embedsEnabled ?? true}
            contactEmail={feed.data?.superAdminEmail ?? 'admin@skoolar.org'}
          />
          {feed.loading && !feed.data ? (
            <Spinner />
          ) : feed.error ? (
            <div className="text-sm text-destructive">{feed.error}</div>
          ) : (
            <div className="space-y-3">
              {allPosts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter community posts">
                  {([
                    ['all', 'All', allPosts.length],
                    ['recitations', 'Recitations', recitationPosts.length],
                    ['reflections', 'Reflections', reflectionPosts.length],
                    ['milestones', 'Milestones', allPosts.filter((p) => p.kind === 'milestone' || p.kind === 'intro').length],
                  ] as const).map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      aria-pressed={filter === key}
                      className={`rounded-full px-3 py-1 text-[11px] border transition-colors ${filter === key ? 'bg-primary text-primary-foreground border-primary font-medium' : 'text-muted-foreground hover:bg-muted/60'}`}
                    >
                      {label} <span className="opacity-70">{count}</span>
                    </button>
                  ))}
                </div>
              )}
              {allPosts.length === 0 && (
                <EmptyState title="A quiet space, for now" hint="Be the first to share a recitation, a gentle reflection or a milestone." />
              )}
              {allPosts.length > 0 && filteredPosts.length === 0 && (
                <EmptyState title={`No ${filter} yet`} hint="Try another filter or share the first one below." />
              )}
              {filteredPosts.map((p, i) => (
                <div key={p.id} className="space-y-3">
                  <PostCard post={p} tick={tick} admin={feed.data?.admin ?? false} myRole={user.role} onChange={() => feed.refetch()} />
                  {i > 0 && (i + 1) % 6 === 0 && <SponsoredCard placement="FEED" />}
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <SponsoredCard placement="LEADERBOARD" />
          <Leaderboard data={leaders} />
        </>
      )}
    </div>
  )
}

// ─────────── adab & admin contact ───────────

function AdabCard({ maxHours, memberMaxHours, isSuper, contactEmail }: { maxHours: number; memberMaxHours: number; isSuper?: boolean; contactEmail: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Card className="rounded-2xl border-gold/30">
      <CardContent className="p-4">
        <button className="flex w-full items-center justify-between text-sm font-medium" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span>Adab of this space</span>
          <span className="text-muted-foreground text-xs">{open ? 'hide' : 'show'}</span>
        </button>
        {open && (
          <ul className="mt-3 text-xs text-muted-foreground space-y-1.5 list-disc pl-4">
            <li>Speak gently and begin with salam — “And speak to people kindly” (Qur&apos;an 2:83).</li>
            <li>Share progress with humility and gratitude to Allah, not boasting. Sincerity over show.</li>
            <li>This space is for encouragement, not debate — “argue… in a way that is best” (16:125) belongs elsewhere.</li>
            <li>Protect privacy: phone numbers, emails, and links other than public video URLs are rejected automatically — never share others&apos; information.</li>
            <li>When correcting a recitation, be brief, kind, and encouraging — a private message is often more respectful than a public one.</li>
            <li>For video recitations, please observe modesty in dress and framing; audio-only is the safest choice in mixed company. The admin may remove what is inappropriate.</li>
            <li>{isSuper ? <>As super admin, you can post updates for up to 100 years, pin posts permanently and use extra upload slots. Members follow the limits you set in Control Center — currently {memberMaxHours} hours per post.</> : <>Every update deletes itself after {maxHours} hours at most — nothing lingers behind you. Need longer? Contact the admin.</>}</li>
          </ul>
        )}
        <p className="mt-2 text-[11px] text-muted-foreground">
          {isSuper ? <>Member limits are managed in Control Center — currently {memberMaxHours} hours. Your super-admin posts have additional time, pinning and upload privileges.</> : <>Need an update to last longer than {maxHours} hours? Contact the admin on WhatsApp{' '}
          <a className="text-primary underline underline-offset-2" href={adminWhatsAppUrl('a longer-lasting community update')} target="_blank" rel="noreferrer">
            {ADMIN_PHONE_DISPLAY}
          </a>.</>}
        </p>
      </CardContent>
    </Card>
  )
}

// ─────────── composer ───────────

function pickRecorderMime(kind: 'audio' | 'video'): string | undefined {
  const candidates =
    kind === 'video'
      ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  if (typeof MediaRecorder === 'undefined') return undefined
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c
    } catch {
      /* keep trying */
    }
  }
  return undefined
}

function Composer({ onPosted, admin, myRole, maxHours, maxUploadMb, maxActiveUploads, activeUploads, canPinPermanent, isSuperAdmin, memberLimits, embedsEnabled, contactEmail }: {
  onPosted: () => void
  admin: boolean
  myRole: string
  maxHours: number
  maxUploadMb: number
  maxActiveUploads: number
  activeUploads: number
  canPinPermanent: boolean
  isSuperAdmin: boolean
  memberLimits: FeedLimits
  embedsEnabled: boolean
  contactEmail: string
}) {
  const [body, setBody] = useState('')
  const [kind, setKind] = useState('post')
  const [durationHours, setDurationHours] = useState(() => String(Math.min(24, maxHours)))
  const [pinPermanent, setPinPermanent] = useState(false)
  const [styleOpen, setStyleOpen] = useState(false)
  const [style, setStyle] = useState<PostStyle>({ ...DEFAULT_POST_STYLE })
  const [embedUrl, setEmbedUrl] = useState('')
  const [allowFeedback, setAllowFeedback] = useState<'members' | 'teachers' | 'off'>('members')
  const [busy, setBusy] = useState(false)
  const max = admin && kind === 'announcement' ? 1000 : 500
  const remaining = max - body.length
  const isAnnouncement = admin && kind === 'announcement'
  const pinPermanentActive = canPinPermanent && pinPermanent
  const isPermanent = isAnnouncement || pinPermanentActive
  const slotsLeft = Math.max(0, maxActiveUploads - activeUploads)
  const uploadAllowed = isAnnouncement || slotsLeft > 0
  const durationPresets = useMemo(() => {
    const base = maxHours > 72 ? [24, 48, 72, 168, 720, 8760, maxHours] : [24, 48, 72, maxHours]
    return Array.from(new Set(base.filter((h) => h >= 1 && h <= maxHours))).sort((a, b) => a - b)
  }, [maxHours])
  const stylePreview = postStylePresentation(style)
  const hasCustomStyle = !isDefaultPostStyle(style)
  const styleSummary = [
    stylePreview.background.key !== 'none' ? stylePreview.background.label : null,
    stylePreview.textColor.key !== 'auto' ? stylePreview.textColor.label : null,
    stylePreview.font.key !== 'sans' ? stylePreview.font.label : null,
    style.align === 'center' ? 'Centered' : null,
  ].filter(Boolean).join(' · ')
  function resetStyle() {
    setStyle({ ...DEFAULT_POST_STYLE })
  }
  useEffect(() => {
    setDurationHours((cur) => {
      const n = Math.round(Number(cur) || Math.min(24, maxHours))
      return String(Math.max(1, Math.min(maxHours, n)))
    })
  }, [maxHours])

  // verse attached from the Reader ("share to the community with my words")
  const [verse, setVerse] = useState<PendingVerse | null>(null)
  useEffect(() => {
    const v = takePendingVerse()
    if (v) {
      setVerse(v)
      setKind('post')
      toast.success(`${v.surahName} ${v.surahId}:${v.ayahNumber} attached — add your reflection or recitation`, { duration: 6000 })
    }
  }, [])

  // recitation media draft
  const [media, setMedia] = useState<DraftMedia | null>(null)
  const [mode, setMode] = useState<'audio' | 'video'>('audio')
  const [recording, setRecording] = useState(false)
  const [recSecs, setRecSecs] = useState(0)
  const [facing, setFacing] = useState<'user' | 'environment'>('user')
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null)
  const mrRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const accumulatedRef = useRef<Blob[]>([])
  const switchingRef = useRef(false)
  const finalStopRef = useRef(false)
  const timerRef = useRef<number | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const previewRef = useRef<HTMLVideoElement | null>(null)

  // accept a designed ayah image from the Reader
  useEffect(() => {
    const img = takePendingImage()
    if (img) {
      setMedia({ blob: img.blob, kind: 'image', mimeType: 'image/png', source: 'upload' })
      setBody(img.caption)
      setKind('post')
      toast.success('Ayah image attached — add a reflection and post')
    }
  }, [])

  // accept a take shared from the Recitation studio
  useEffect(() => {
    const p = takePendingRecitation()
    if (p) {
      setMedia({ blob: p.blob, kind: p.kind, mimeType: p.mimeType, source: 'studio' })
      setKind('recitation')
      toast.success('Your studio take is attached — add a caption and share')
    }
  }, [])

  useEffect(() => {
    if (!recording) {
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = null
      return
    }
    timerRef.current = window.setInterval(() => setRecSecs((s) => s + 1), 1000)
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [recording])

  const hours = useMemo(() => {
    if (isPermanent) return undefined // pinned & permanent
    return Math.max(1, Math.min(maxHours, Math.round(Number(durationHours) || Math.min(24, maxHours))))
  }, [isPermanent, durationHours, maxHours])

  function pickMimeType(kind: 'audio' | 'video') {
    return pickRecorderMime(kind)
  }

  useEffect(() => {
    const v = previewRef.current
    if (v && liveStream) {
      v.srcObject = liveStream
      void v.play().catch(() => {})
    }
    return () => { if (v) v.srcObject = null }
  }, [liveStream])

  useEffect(() => {
    return () => {
      try { mrRef.current?.stop() } catch { /* ignore */ }
      setLiveStream((s) => { s?.getTracks().forEach((t) => t.stop()); return null })
    }
  }, [])

  async function startRecording(m: 'audio' | 'video', chosenFacing: 'user' | 'environment' = facing) {
    if (!uploadAllowed) {
      toast.error(`You've used all ${maxActiveUploads} active upload slot${maxActiveUploads === 1 ? '' : 's'}. Delete an upload or wait for it to expire.`)
      return
    }
    setMode(m)
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        m === 'video' ? { audio: true, video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: { ideal: chosenFacing } } } : { audio: true },
      )
      setLiveStream(stream)
      chunksRef.current = []
      accumulatedRef.current = []
      finalStopRef.current = false
      switchingRef.current = false
      const mimeType = pickMimeType(m)
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
      }
      const handleStop = () => {
        const activeMr = mrRef.current
        const type = activeMr?.mimeType || mimeType || (m === 'video' ? 'video/webm' : 'audio/webm')
        // if switching cameras, stash this segment and start a new recorder on the new stream
        if (switchingRef.current) {
          switchingRef.current = false
          if (chunksRef.current.length) accumulatedRef.current.push(new Blob(chunksRef.current, { type }))
          chunksRef.current = []
          const oldStream = activeMr?.stream
          oldStream?.getTracks().forEach((t) => t.stop())
          const nextStream = (activeMr as unknown as { __nextStream?: MediaStream } | null)?.__nextStream
          if (nextStream) {
            setLiveStream(nextStream)
            const nextMr = new MediaRecorder(nextStream, mimeType ? { mimeType } : undefined)
            nextMr.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data) }
            nextMr.onstop = handleStop
            mrRef.current = nextMr
            try { nextMr.start(250) } catch { /* ignore */ }
          } else {
            setLiveStream(null)
            setRecording(false)
          }
          return
        }
        const all = [...accumulatedRef.current, ...(chunksRef.current.length ? [new Blob(chunksRef.current, { type })] : [])]
        const blob = new Blob(all, { type })
        if (blob.size > 0) {
          setMedia({ blob, kind: m, mimeType: type, source: 'recording' })
          if (kind === 'post' || kind === 'milestone' || kind === 'intro') setKind('recitation')
        }
        activeMr?.stream?.getTracks().forEach((t) => t.stop())
        setLiveStream(null)
        accumulatedRef.current = []
        chunksRef.current = []
      }
      mr.onstop = handleStop
      mrRef.current = mr
      setRecSecs(0)
      mr.start(250)
      setRecording(true)
    } catch {
      toast.error(m === 'video' ? 'Camera and microphone permission are needed to record video' : 'Microphone permission is needed to record')
    }
  }

  function stopRecording() {
    finalStopRef.current = true
    switchingRef.current = false
    try {
      mrRef.current?.stop()
    } catch {
      /* already stopped */
    }
    setRecording(false)
  }

  async function switchCamera() {
    const mr = mrRef.current
    if (!mr || mr.state === 'inactive') return
    const next = facing === 'user' ? 'environment' : 'user'
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: { ideal: next } },
      })
      switchingRef.current = true
      ;(mr as unknown as { __nextStream?: MediaStream }).__nextStream = newStream
      // stop current recorder; onstop will stash chunks and start a new recorder on __nextStream
      mr.stop()
      // stop old video/audio tracks after stop schedules; they will be stopped in onstop for old stream
      // but we need to stop old stream tracks (except we already do in onstop? onstop stops current stream tracks)
      // onstop as written stops `stream` (the original) which is wrong when switching. adjust by stopping mr.stream.
      setFacing(next)
    } catch {
      toast.error('Could not switch camera on this device')
    }
  }

  function onFileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = '' // allow re-choosing the same file later
    if (!f) return
    const kindMatch = f.type.startsWith('audio/') ? 'audio' : f.type.startsWith('video/') ? 'video' : f.type.startsWith('image/') ? 'image' : null
    if (!kindMatch) {
      toast.error('Please choose an audio, video, or image file')
      return
    }
    if (!uploadAllowed) {
      toast.error(`You've used all ${maxActiveUploads} active upload slot${maxActiveUploads === 1 ? '' : 's'}. Delete an upload or wait for it to expire.`)
      return
    }
    if (f.size > maxUploadMb * 1024 * 1024) {
      toast.error(`Attachments are limited to ${maxUploadMb} MB — contact ${contactEmail} for a larger allowance`)
      return
    }
    setMedia({ blob: f, kind: kindMatch, mimeType: f.type || (kindMatch === 'image' ? 'image/jpeg' : kindMatch === 'video' ? 'video/mp4' : 'audio/mpeg'), source: 'upload' })
    if (kind === 'post' || kind === 'milestone' || kind === 'intro') setKind('recitation')
  }

  async function post() {
    if (!body.trim() && !embedUrl.trim() && !media) return
    if (media && !uploadAllowed) {
      toast.error(`You've used all ${maxActiveUploads} active upload slot${maxActiveUploads === 1 ? '' : 's'}. Delete an upload or wait for it to expire.`)
      return
    }
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('body', body.trim())
      fd.append('kind', kind)
      fd.append('allowFeedback', allowFeedback)
      if (hours !== undefined && Number.isFinite(hours)) fd.append('hours', String(hours))
      if (!isAnnouncement && pinPermanentActive) fd.append('permanent', '1')
      const cleanStyle = sanitizePostStyle(style)
      const postMeta: Record<string, unknown> = {}
      if (verse) postMeta.verse = verse
      if (cleanStyle) postMeta.style = cleanStyle
      fd.append('meta', JSON.stringify(postMeta))
      if (media) {
        const ext = (media.mimeType.split('/')[1] || (media.kind === 'video' ? 'webm' : media.kind === 'image' ? 'jpg' : 'webm')).replace(/[^a-z0-9]/gi, '').slice(0, 10) || 'bin'
        const name = media.source === 'upload' && (media.blob as File).name ? (media.blob as File).name : `recitation.${ext}`
        fd.append('media', media.blob, name)
      }
      if (embedUrl.trim()) fd.append('embedUrl', embedUrl.trim())
      const res = await fetch('/api/community/posts', { method: 'POST', body: fd, credentials: 'same-origin' })
      const out = await res.json().catch(() => ({}) as { ok?: boolean; error?: string })
      if (!res.ok || out.ok === false) throw new ApiError(out.error || 'Could not share right now', res.status)
      toast.success(
        kind === 'announcement'
          ? 'Announcement pinned for the community'
          : pinPermanentActive
            ? 'Shared — pinned permanently until you remove it'
            : 'Shared — it will delete itself when the time ends',
      )
      setBody('')
      setMedia(null)
      setVerse(null)
      setEmbedUrl('')
      setPinPermanent(false)
      setStyle({ ...DEFAULT_POST_STYLE })
      setStyleOpen(false)
      setDurationHours(String(Math.min(24, maxHours)))
      onPosted()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not share right now')
    } finally {
      setBusy(false)
    }
  }

  const recordingLabel = `${Math.floor(recSecs / 60)}:${String(recSecs % 60).padStart(2, '0')}`

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">Share with the community</div>
            <div className="text-[11px] text-muted-foreground">Encouragement, recitations, reflections or milestones — temporary by design.</div>
          </div>
          <Badge variant="outline" className="text-[10px] shrink-0">✨ New post</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-muted/25 px-3 py-2 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">{isSuperAdmin ? 'Your super-admin privileges' : 'Admin limits'}</span>
          <Badge variant="outline" className="text-[10px]">
            ⏱ up to {fmtDurationHours(maxHours)}{isSuperAdmin ? ` · members ${memberLimits.maxPostHours}h` : ''}
          </Badge>
          <Badge variant="outline" className="text-[10px]">📎 {maxUploadMb} MB max</Badge>
          <Badge variant="outline" className={`text-[10px] ${!isAnnouncement && slotsLeft === 0 ? 'border-destructive/50 text-destructive' : ''}`}>
            {isAnnouncement
              ? '🖼 announcement art allowed'
              : `⬆ ${slotsLeft} of ${maxActiveUploads} upload slot${maxActiveUploads === 1 ? '' : 's'} left${isSuperAdmin ? ` · members ${memberLimits.maxActiveUploadsPerUser}` : ''}`}
          </Badge>
          {canPinPermanent && <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-700 dark:text-amber-300">📌 permanent pin available</Badge>}
          <span className="ml-auto text-[10px]">Video links are unlimited</span>
        </div>
        {verse && (
          <div className="rounded-xl border border-gold/40 bg-gold/[0.05] p-3 relative">
            <button
              onClick={() => setVerse(null)}
              className="absolute top-2 right-2 text-[10px] rounded-full border px-2 py-0.5 text-muted-foreground hover:bg-muted/60"
              aria-label="Remove attached verse"
            >
              remove
            </button>
            <div dir="rtl" className="text-right pr-14">
              <span className="quran-text font-scheherazade text-xl leading-loose">{verse.arabic}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
              <Badge variant="outline" className="border-gold/50 text-gold text-[10px]">📖 {verse.surahName} {verse.surahId}:{verse.ayahNumber}</Badge>
              <a className="text-primary underline underline-offset-2" href={hrefFor(`/quran/${verse.surahId}?ayah=${verse.ayahNumber}`)}>open in reader</a>
            </div>
            {verse.translation && <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{verse.translation}</p>}
            <p className="mt-1.5 text-[10px] text-muted-foreground">This verse will appear in your post — write your explanation below, or attach your own recitation.</p>
          </div>
        )}
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, max))}
          placeholder="Share a recitation, a gentle reflection, a milestone, or greet new members…"
          rows={3}
          aria-label="Community post"
        />

        {/* WhatsApp-status-inspired text styling: colours, backgrounds, fonts */}
        <div className="rounded-2xl border bg-muted/15 p-2.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setStyleOpen((o) => !o)}
              aria-expanded={styleOpen}
              className="flex min-w-0 flex-wrap items-center gap-1.5 text-left text-xs font-medium"
            >
              <span>🎨 Colors, backgrounds &amp; fonts</span>
              <span className="truncate text-[10px] font-normal text-muted-foreground">
                {hasCustomStyle ? styleSummary : 'Make your words stand out'}
              </span>
            </button>
            <div className="flex items-center gap-1.5">
              {hasCustomStyle && (
                <button type="button" onClick={resetStyle} className="text-[10px] text-muted-foreground underline underline-offset-2 hover:text-foreground">
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setStyleOpen((o) => !o)}
                aria-label={styleOpen ? 'Hide style options' : 'Show style options'}
                className="rounded-full border px-2.5 py-1 text-[10px] text-muted-foreground hover:bg-muted/60"
              >
                {styleOpen ? 'Hide' : 'Customize'}
              </button>
            </div>
          </div>
          {styleOpen && (
            <div className="space-y-3">
              <div
                className={`rounded-2xl border px-4 py-3.5 ${stylePreview.background.key === 'none' ? 'bg-muted/30' : 'border-white/10 shadow-sm'}`}
                style={{
                  background: stylePreview.background.css || undefined,
                  color: stylePreview.color,
                  fontFamily: stylePreview.font.family,
                  textAlign: style.align,
                }}
              >
                <div
                  className="mb-1 text-[9px] font-semibold uppercase tracking-[0.18em] opacity-60"
                  style={{ fontFamily: 'var(--font-geist-sans), ui-sans-serif, sans-serif' }}
                >
                  Live preview
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                  {body.trim() || 'Your words will appear in this colour, background and font…'}
                </p>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Background</div>
                <div className="flex flex-wrap gap-2">
                  {POST_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.key}
                      type="button"
                      onClick={() => setStyle((prev) => ({ ...prev, background: bg.key }))}
                      aria-label={`Background: ${bg.label}`}
                      aria-pressed={style.background === bg.key}
                      title={bg.label}
                      className={`relative h-8 w-8 rounded-full border-2 transition-transform hover:scale-105 ${style.background === bg.key ? 'scale-105 border-primary ring-2 ring-primary/30' : 'border-border'}`}
                      style={{
                        background: bg.css || undefined,
                        backgroundColor: bg.key === 'none' ? 'var(--muted)' : undefined,
                      }}
                    >
                      {style.background === bg.key && (
                        <span className={`absolute inset-0 flex items-center justify-center text-[11px] font-bold ${bg.dark ? 'text-white drop-shadow' : 'text-foreground'}`}>✓</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Text color</div>
                <div className="flex flex-wrap gap-2">
                  {POST_TEXT_COLORS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setStyle((prev) => ({ ...prev, textColor: c.key }))}
                      aria-label={`Text color: ${c.label}`}
                      aria-pressed={style.textColor === c.key}
                      title={c.label}
                      className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 ${style.textColor === c.key ? 'scale-105 border-primary ring-2 ring-primary/30' : 'border-border'}`}
                      style={{
                        background: c.hex ?? 'linear-gradient(135deg, #0f172a 0 50%, #f8fafc 50% 100%)',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Font</div>
                <div className="flex flex-wrap gap-1.5">
                  {POST_FONTS.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setStyle((prev) => ({ ...prev, font: f.key }))}
                      aria-pressed={style.font === f.key}
                      style={{ fontFamily: f.family }}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${style.font === f.key ? 'border-primary bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted/60'}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Align</span>
                {(['left', 'center'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setStyle((prev) => ({ ...prev, align: a }))}
                    aria-pressed={style.align === a}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] capitalize ${style.align === a ? 'border-primary bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted/60'}`}
                  >
                    {a === 'left' ? '⬅ Left' : '↔ Center'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {embedsEnabled && (
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="community-embed">Attach a video (YouTube, TikTok, Facebook, Instagram, X)</Label>
            <Input
              id="community-embed"
              value={embedUrl}
              onChange={(e) => setEmbedUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=…  — pasted as a video, not a plain link"
              className="h-9 text-xs"
            />
            <p className="text-[10px] text-muted-foreground">Video links may be shared unlimited times. Only uploaded files count toward your {maxActiveUploads} active upload slot{maxActiveUploads === 1 ? '' : 's'}. Links inside your written reflection stay ordinary text.</p>
          </div>
        )}

        {/* recitation capture */}
        <div className="rounded-xl border bg-muted/30 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {recording ? (
              <>
                <Button size="sm" variant="destructive" onClick={stopRecording}>■ Stop ({recordingLabel})</Button>
                {mode === 'video' && (
                  <Button size="sm" variant="outline" onClick={() => void switchCamera()}>
                    Switch camera ({facing === 'user' ? 'front' : 'rear'})
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" disabled={!uploadAllowed} onClick={() => startRecording('audio')}>🎙 Record audio</Button>
                <Button size="sm" variant="outline" disabled={!uploadAllowed} onClick={() => startRecording('video', facing)}>🎥 Record video</Button>
                <Button size="sm" variant="ghost" onClick={() => setFacing((f) => f === 'user' ? 'environment' : 'user')} aria-label="Switch camera">
                  {facing === 'user' ? 'Front camera' : 'Rear camera'}
                </Button>
                <Button size="sm" variant="ghost" disabled={!uploadAllowed} onClick={() => fileRef.current?.click()}>📎 Upload file</Button>
              </>
            )}
            <input ref={fileRef} type="file" accept="audio/*,video/*,image/*" className="hidden" onChange={onFileChosen} aria-label="Upload a media file" />
            {media && !recording && (
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setMedia(null)}>Remove</Button>
            )}
          </div>
          {!isAnnouncement && slotsLeft === 0 && (
            <p className="text-[11px] rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-400">
              You&apos;ve used your {maxActiveUploads} active upload slot{maxActiveUploads === 1 ? '' : 's'}. Delete an upload or wait for it to expire — you can still post text and unlimited video links.
            </p>
          )}
          {recording && (
            <div className="space-y-2">
              {mode === 'video' ? (
                <video ref={previewRef} autoPlay muted playsInline className="w-full max-h-64 rounded-xl bg-black object-contain" />
              ) : null}
              <p className="text-xs text-destructive">Recording {mode === 'video' ? 'video' : 'audio'}… {mode === 'video' ? 'check your frame, then recite. ' : ''}Keep it short and heartfelt.</p>
            </div>
          )}
          {media && !recording && (
            <div className="space-y-1.5">
              {media.kind === 'audio' ? (
                <audio controls src={URL.createObjectURL(media.blob)} className="w-full h-9" />
              ) : media.kind === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={URL.createObjectURL(media.blob)} alt="Selected upload" className="w-full max-h-56 rounded-lg object-contain bg-black/5" />
              ) : (
                <video controls src={URL.createObjectURL(media.blob)} className="w-full max-h-56 rounded-lg bg-black/5" />
              )}
              <p className="text-[10px] text-muted-foreground">
                {media.source === 'studio' ? 'Take from your recitation studio' : media.source === 'upload' ? 'Uploaded file' : 'Recorded just now'} · {fmtSize(media.blob.size)}
                {media.kind === 'video' ? ' · uploads privately, visible to signed-in members only' : ''}
              </p>
            </div>
          )}
          {media?.kind === 'video' && (
            <p className="text-[10px] text-gold-foreground/90 bg-gold/10 rounded-lg px-2.5 py-1.5">
              A note on modesty: audio-only is the safest choice in mixed company. If sharing video, please dress and frame modestly — the admin may remove what is inappropriate.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger className="w-40 h-8 text-xs" aria-label="Post type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="post">Reflection</SelectItem>
              <SelectItem value="recitation">Recitation</SelectItem>
              <SelectItem value="milestone">Milestone</SelectItem>
              <SelectItem value="intro">Introduction</SelectItem>
              {admin && <SelectItem value="announcement">Announcement (pinned)</SelectItem>}
            </SelectContent>
          </Select>

          {isAnnouncement ? (
            <Badge variant="outline" className="border-gold/50 text-gold text-[10px]">pinned · stays until removed</Badge>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5" title={`Custom duration, maximum ${maxHours} hours${canPinPermanent ? ' (or pin permanently)' : ''}`}>
              <span className="text-muted-foreground">Stays for</span>
              {canPinPermanent && (
                <button
                  type="button"
                  onClick={() => setPinPermanent((v) => !v)}
                  aria-pressed={pinPermanent}
                  className={`rounded-full border px-2.5 py-1 text-[11px] ${pinPermanent ? 'border-amber-500 bg-amber-500/15 font-medium text-amber-700 dark:text-amber-300' : 'text-muted-foreground hover:bg-muted/60'}`}
                >
                  📌 Pin permanently
                </button>
              )}
              {pinPermanentActive ? (
                <Badge variant="outline" className="border-amber-500/50 text-[10px] text-amber-700 dark:text-amber-300">pinned until you remove it</Badge>
              ) : (
                <>
                  {durationPresets.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setDurationHours(String(h))}
                      aria-pressed={hours === h}
                      title={`${h} hour${h === 1 ? '' : 's'}`}
                      className={`rounded-full border px-2.5 py-1 text-[11px] ${hours === h ? 'bg-primary text-primary-foreground border-primary font-medium' : 'text-muted-foreground hover:bg-muted/60'}`}
                    >
                      {h === maxHours ? `${fmtDurationHours(h)} max` : fmtDurationHours(h)}
                    </button>
                  ))}
                  <Input
                    inputMode="numeric"
                    value={durationHours}
                    onChange={(e) => setDurationHours(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    onBlur={() => setDurationHours(String(hours ?? Math.min(24, maxHours)))}
                    className="w-16 h-8 text-xs"
                    aria-label="Custom duration in hours"
                  />
                  <span className="text-muted-foreground">h · max {fmtDurationHours(maxHours)}</span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Feedback:</span>
          <Select value={allowFeedback} onValueChange={(v) => setAllowFeedback(v as 'members' | 'teachers' | 'off')}>
            <SelectTrigger className="w-64 h-8 text-xs" aria-label="Who may comment or correct"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="members">Everyone may comment &amp; correct</SelectItem>
              <SelectItem value="teachers">Only teachers may comment &amp; correct</SelectItem>
              <SelectItem value="off">No comments or corrections</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <div className="h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden="true">
            <div
              className={`h-full transition-all ${remaining < 0 ? 'bg-destructive' : 'bg-primary'}`}
              style={{ width: `${Math.min(100, Math.max(0, (body.length / max) * 100))}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-[11px] ${remaining < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
              {remaining < 0 ? `${-remaining} over the limit` : `${body.length}/${max} characters`}
            </span>
            <div className="flex items-center gap-2">
              {busy && media && <span className="text-[10px] text-muted-foreground animate-pulse">Uploading {media.kind}…</span>}
              <Button size="sm" disabled={busy || (!body.trim() && !embedUrl.trim() && !media) || remaining < 0 || (!!media && !uploadAllowed)} onClick={post}>
                {busy ? (media ? 'Uploading & sharing…' : 'Sharing…') : 'Share'}
              </Button>
            </div>
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground">
          {myRole === 'TEACHER' || myRole === 'ADMIN'
            ? 'As a teacher, your corrections carry a badge — keep them brief and kind.'
            : 'Members and teachers who view your recitation can comment or correct — exactly as you allow above.'}
          <span className="block">
            {isSuperAdmin
              ? `Super-admin limits: up to ${fmtDurationHours(maxHours)} (or permanent pin), ${maxActiveUploads} active upload slots and ${maxUploadMb} MB per file. Member limits from Control Center: ${memberLimits.maxPostHours}h, ${memberLimits.maxActiveUploadsPerUser} upload${memberLimits.maxActiveUploadsPerUser === 1 ? '' : 's'}, ${memberLimits.maxUploadMb} MB.`
              : `Admin-set limits: up to ${maxHours} hours, ${maxActiveUploads} active upload${maxActiveUploads === 1 ? '' : 's'} and ${maxUploadMb} MB per file. Need more? Contact ${contactEmail}.`}
          </span>
        </p>
      </CardContent>
    </Card>
  )
}

// ─────────── post card ───────────

function PostCard({ post, tick, admin, myRole, onChange }: { post: FeedPost; tick: number; admin: boolean; myRole: string; onChange: () => void }) {
  const [liked, setLiked] = useState(post.likedByMe)
  const [likes, setLikes] = useState(post.likes)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [openComments, setOpenComments] = useState(false)
  const [editing, setEditing] = useState(false)

  const adminCanEdit = admin && post.kind === 'announcement'

  async function toggleLike() {
    try {
      const r = await apiPost<{ liked: boolean; likes: number }>(`/community/posts/${post.id}/like`)
      setLiked(r.liked)
      setLikes(r.likes)
    } catch (e) {
      toast.error(e instanceof ApiError && e.status === 401 ? 'Sign in to like posts' : 'Could not save that')
    }
  }

  async function del() {
    try {
      await apiDelete(`/community/posts/${post.id}`)
      if (post.kind === 'announcement') broadcastAppEvent('announcements')
      toast.success(post.mine ? 'Your post is gone — nothing lingers' : 'Post removed')
      onChange()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed')
    }
  }

  async function moderate(action: string, hours?: number) {
    try {
      await apiPatch(`/community/posts/${post.id}`, { action, hours })
      toast.success(
        action === 'extend' ? `Extended by ${hours}h`
        : action === 'permanent' ? 'Pinned — it will stay until you remove it'
        : action === 'pin' ? 'Pinned to the top'
        : action === 'unpin' ? 'Unpinned'
        : action === 'hide' ? 'Hidden from members'
        : 'Visible again',
      )
      onChange()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed')
    }
  }

  const isAnnouncement = post.kind === 'announcement'
  const canComment = canCommentLocal(post, myRole)
  const isTeacher = ['TEACHER', 'ADMIN'].includes(myRole)

  return (
    <Card
      className={`rounded-2xl transition-shadow hover:shadow-md ${
        isAnnouncement || post.pinned
          ? 'border-gold/50 bg-gold/[0.04]'
          : post.kind === 'recitation' || post.media
            ? 'border-emerald-500/25'
            : post.kind === 'milestone'
              ? 'border-amber-500/25'
              : post.kind === 'intro'
                ? 'border-sky-500/25'
                : ''
      }`}
    >
      <CardContent className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-medium inline-flex items-center">{post.author}<RoleBadges role={post.authorRole} isSuperAdmin={post.authorIsSuperAdmin} teacherStatus={post.authorTeacherStatus} memberTier={post.authorMemberTier} /></span>
          <Badge variant="outline" className="text-[10px]">{KIND_LABEL[post.kind] ?? post.kind}</Badge>
          {post.media && <Badge variant="outline" className="text-[10px]">{post.media.kind === 'video' ? '🎥' : post.media.kind === 'image' ? '🖼' : '🎙'} {fmtSize(post.media.sizeBytes)}</Badge>}
          {post.embed && <Badge variant="outline" className="text-[10px]">▶ {PROVIDER_LABEL[post.embed.provider ?? ''] ?? 'Video'} link</Badge>}
          {typeof post.meta.verse === 'object' && post.meta.verse !== null && <Badge variant="outline" className="border-gold/50 text-gold text-[10px]">📖 Verse</Badge>}
          {post.pinned && post.kind !== 'announcement' && <Badge variant="outline" className="border-gold/50 text-gold text-[10px]">📌 pinned</Badge>}
          {post.status === 'HIDDEN' && <Badge variant="outline" className="text-[10px]">hidden</Badge>}
          <span className="text-[11px] text-muted-foreground">· {timeAgo(post.createdAt)}</span>
          <span className={`text-[11px] ml-auto ${post.expiresAt ? 'text-muted-foreground' : 'text-gold'}`} title={post.expiresAt ? 'Deletes itself automatically' : post.mine ? 'Pinned permanently until you remove it' : 'Stays until the admin removes it'}>
            {post.expiresAt ? `⏳ ${timeLeft(post.expiresAt, tick)}` : post.mine && post.pinned ? '📌 pinned permanently' : '📌 stays until admin removes'}
          </span>
        </div>
        {isAnnouncement && typeof post.meta.title === 'string' && post.meta.title && (
          <h3 className="text-base font-semibold leading-snug">{post.meta.title}</h3>
        )}
        {(() => {
          const pstyle = normalizePostStyle(post.meta.style)
          const presentation = postStylePresentation(pstyle)
          const styled = !isDefaultPostStyle(pstyle)
          if (!styled) return <p className="text-sm leading-relaxed whitespace-pre-wrap">{post.body}</p>
          const hasBackground = presentation.background.key !== 'none'
          return (
            <div
              className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${hasBackground ? 'rounded-2xl border border-white/10 px-4 py-3.5 shadow-sm' : 'px-0.5'}`}
              style={{
                background: presentation.background.css || undefined,
                color: presentation.color,
                fontFamily: presentation.font.family,
                textAlign: pstyle.align,
              }}
            >
              {post.body}
            </div>
          )
        })()}

        {typeof post.meta.verse === 'object' && post.meta.verse !== null && (
          <VerseCard verse={post.meta.verse as unknown as VerseMeta} />
        )}

        {isAnnouncement && typeof post.meta.marquee === 'string' && post.meta.marquee && (
          <div className="overflow-hidden rounded-lg border border-gold/40 bg-gold/10 py-1.5">
            <div className="qareen-marquee whitespace-nowrap text-xs font-medium px-3 text-gold-foreground">
              {post.meta.marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {post.meta.marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {post.meta.marquee}
            </div>
          </div>
        )}

        {post.embed && (
          <div className="overflow-hidden rounded-xl border bg-black/5">
            <iframe
              src={post.embed.url}
              title={`Shared ${PROVIDER_LABEL[post.embed.provider ?? ''] ?? 'video'} recitation`}
              className="aspect-video w-full"
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
            {post.embed.sourceUrl && (
              <div className="px-3 py-1.5 text-[10px] text-muted-foreground truncate">
                Shared from {PROVIDER_LABEL[post.embed.provider ?? ''] ?? 'a video platform'} · this link can be shared again without using your upload slot
              </div>
            )}
          </div>
        )}

        {post.media && (() => {
          const mediaUrl = postMediaUrl(post.id, post.media.id)
          return post.media.kind === 'video' ? (
            <video controls preload="metadata" src={mediaUrl} className="w-full max-h-72 rounded-xl bg-black/10" />
          ) : post.media.kind === 'image' ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl} alt={`${post.media.kind === 'image' ? 'Shared image' : 'Shared media'} by ${post.author}`} className="w-full max-h-72 rounded-xl object-cover" />
          ) : (
            <audio controls preload="metadata" src={mediaUrl} className="w-full h-10" />
          )
        })()}

        <div className="flex items-center gap-2 pt-0.5 flex-wrap">
          <button
            onClick={toggleLike}
            className={`text-xs rounded-full border px-2.5 py-1 ${liked ? 'bg-primary/10 border-primary/40 text-primary' : 'text-muted-foreground hover:bg-muted/60'}`}
            aria-pressed={liked}
            aria-label="Like this post"
          >
            {liked ? '♥' : '♡'} {likes}
          </button>
          {post.allowFeedback !== 'off' && (
            <button
              onClick={() => setOpenComments((v) => !v)}
              className={`text-xs rounded-full border px-2.5 py-1 ${openComments ? 'bg-primary/10 border-primary/40 text-primary' : 'text-muted-foreground hover:bg-muted/60'}`}
              aria-expanded={openComments}
            >
              💬 {post.commentsCount} {post.allowFeedback === 'teachers' && !post.mine && !isTeacher ? '(teachers only)' : ''}
            </button>
          )}
          {post.allowFeedback === 'off' && <span className="text-[11px] text-muted-foreground">Feedback closed by author</span>}
          {adminCanEdit && (
            <button onClick={() => setEditing(true)} className="text-xs rounded-full border px-2.5 py-1 text-muted-foreground hover:bg-muted/60">
              Edit announcement
            </button>
          )}
          {(post.mine || admin) && (
            <button onClick={() => setConfirmDelete((v) => !v)} className="text-xs rounded-full border px-2.5 py-1 text-muted-foreground hover:bg-muted/60">
              Delete
            </button>
          )}
          {admin && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="text-xs rounded-full border px-2.5 py-1 text-muted-foreground hover:bg-muted/60" aria-label="Admin moderation">Moderate ▾</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="rounded-xl">
                <DropdownMenuLabel className="text-[10px]">Admin moderation</DropdownMenuLabel>
                {post.status === 'HIDDEN' ? (
                  <DropdownMenuItem onClick={() => moderate('unhide')}>Unhide</DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => moderate('hide')}>Hide from members</DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => moderate(post.pinned ? 'unpin' : 'pin')}>{post.pinned ? 'Unpin' : 'Pin to top'}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px]">Keep longer (on request)</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => moderate('extend', 24)}>+24 hours</DropdownMenuItem>
                <DropdownMenuItem onClick={() => moderate('extend', 48)}>+48 hours</DropdownMenuItem>
                <DropdownMenuItem onClick={() => moderate('extend', 168)}>+7 days</DropdownMenuItem>
                <DropdownMenuItem onClick={() => moderate('extend', 720)}>+30 days</DropdownMenuItem>
                <DropdownMenuItem onClick={() => moderate('permanent')}>Pin permanently</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {confirmDelete && (
          <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs">
            <span className="text-muted-foreground">{post.mine ? 'Remove your post and its recording now?' : isAnnouncement ? 'Delete this announcement everywhere?' : 'Remove this post as admin?'}</span>
            <Button size="sm" variant="destructive" onClick={del}>Yes, delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button>
          </div>
        )}
        {adminCanEdit && (
          <Dialog open={editing} onOpenChange={setEditing}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto scroll-elegant">
              <DialogHeader>
                <DialogTitle className="text-base">Edit announcement</DialogTitle>
                <DialogDescription className="text-xs">Updates every surface immediately and reappears once as a revised overlay for members.</DialogDescription>
              </DialogHeader>
              {editing && <AnnouncementEditor key={post.id} post={post} onSaved={() => { setEditing(false); onChange() }} onCancel={() => setEditing(false)} />}
            </DialogContent>
          </Dialog>
        )}
        {openComments && <CommentsThread postId={post.id} canComment={canComment} isTeacher={isTeacher} myRole={myRole} onCount={() => onChange()} />}
      </CardContent>
    </Card>
  )
}

// ─────────── comments & corrections ───────────

/** A Qur'anic verse attached from the reader — Arabic, translation, deep link. */
function VerseCard({ verse }: { verse: VerseMeta }) {
  const sid = Math.max(1, Math.min(114, Math.round(Number(verse.surahId)) || 1))
  const ay = Math.max(1, Math.round(Number(verse.ayahNumber)) || 1)
  return (
    <div className="rounded-xl border border-gold/40 bg-gold/[0.05] p-3.5">
      <div dir="rtl" className="text-right">
        <span className="quran-text font-scheherazade text-2xl leading-loose">{String(verse.arabic ?? '')}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
        <Badge variant="outline" className="border-gold/50 text-gold text-[10px]">📖 {verse.surahName} {sid}:{ay}</Badge>
        <a className="text-primary underline underline-offset-2" href={hrefFor(`/quran/${sid}?ayah=${ay}`)}>open in reader</a>
        <a className="text-primary underline underline-offset-2" href={hrefFor(`/tajweed`)}>study its tajweed</a>
      </div>
      {verse.translation && (
        <p className="mt-2 text-xs text-muted-foreground leading-relaxed border-t pt-2">{String(verse.translation).slice(0, 600)}</p>
      )}
    </div>
  )
}

// ─────────── comments & corrections (thread) ───────────

function CommentsThread({ postId, canComment, isTeacher }: { postId: string; canComment: boolean; isTeacher: boolean; myRole: string; onCount: () => void }) {
  const thread = useApiData<CommentsData>(`/community/posts/${postId}/comments`)
  const [text, setText] = useState('')
  const [asCorrection, setAsCorrection] = useState(false)
  const [busy, setBusy] = useState(false)

  const comments = thread.data?.comments ?? []
  const viewerSignedIn = thread.data?.viewerSignedIn ?? false
  const mayComment = (thread.data?.canComment ?? canComment) && viewerSignedIn
  const mayCorrect = isTeacher && viewerSignedIn

  async function submit() {
    if (!text.trim()) return
    setBusy(true)
    try {
      await apiPost(`/community/posts/${postId}/comments`, { body: text.trim(), kind: asCorrection && mayCorrect ? 'correction' : 'comment' })
      setText('')
      setAsCorrection(false)
      thread.refetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not comment right now')
    } finally {
      setBusy(false)
    }
  }

  async function removeComment(id: string) {
    try {
      await apiDelete(`/community/posts/${postId}/comments/${id}`)
      thread.refetch()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed')
    }
  }

  if (thread.loading && !thread.data) return <Spinner />
  if (thread.error) return <div className="text-xs text-destructive">{thread.error}</div>

  return (
    <div className="rounded-xl border bg-muted/20 p-3 space-y-2.5">
      {comments.length === 0 && (
        <p className="text-[11px] text-muted-foreground">
          No comments yet. {mayComment ? 'Be gentle and encouraging — or, if you are a teacher, mark your note as a correction.' : ''}
        </p>
      )}
      {comments.map((c) => (
        <div key={c.id} className={`rounded-lg border px-3 py-2 text-xs ${c.kind === 'correction' ? 'border-gold/50 bg-gold/[0.06]' : ''}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1">
            <span className="font-medium inline-flex items-center">{c.author}<RoleBadges role={c.authorRole} isSuperAdmin={c.authorIsSuperAdmin} teacherStatus={c.authorTeacherStatus} memberTier={c.authorMemberTier} size="xs" /></span>
            {c.kind === 'correction' && <Badge variant="outline" className="border-gold/50 text-gold text-[9px]">Correction</Badge>}
            <span className="text-[10px] text-muted-foreground ml-auto">{timeAgo(c.createdAt)}</span>
            {c.mine && (
              <button className="text-[10px] text-destructive hover:underline" onClick={() => removeComment(c.id)}>delete</button>
            )}
          </div>
          <p className="leading-relaxed whitespace-pre-wrap">{c.body}</p>
        </div>
      ))}

      {!viewerSignedIn ? (
        <div className="text-[11px] text-muted-foreground pt-1">Sign in to like or comment. <a href="#/auth/signin" className="text-primary font-medium">Sign in</a></div>
      ) : mayComment ? (
        <div className="space-y-1.5 pt-1">
          <div className="flex gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 500))}
              placeholder={asCorrection ? 'Your gentle correction… (brief, kind, encouraging)' : 'A gentle comment…'}
              className="h-9 text-xs"
              aria-label="Write a comment"
            />
            <Button size="sm" disabled={busy || !text.trim()} onClick={submit}>{busy ? '…' : 'Send'}</Button>
          </div>
          <div className="flex items-center justify-between">
            {mayCorrect ? (
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={asCorrection} onChange={(e) => setAsCorrection(e.target.checked)} className="accent-primary" />
                Mark as correction (badged, for tajweed/memorization notes)
              </label>
            ) : (
              <span className="text-[10px] text-muted-foreground">Corrections are reserved for teachers — everyone else comments.</span>
            )}
            <span className="text-[10px] text-muted-foreground">“And speak to people kindly” (2:83)</span>
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          {thread.data?.allowFeedback === 'off'
            ? 'The author has closed feedback on this post.'
            : 'The author receives feedback from teachers only on this recitation.'}
        </p>
      )}
    </div>
  )
}

// ─────────── leaderboard ───────────

function Leaderboard({ data }: { data: { data: { board: LeaderRow[] } | null; loading: boolean; error: string | null } }) {
  if (data.loading) return <Spinner />
  if (data.error) return <div className="text-sm text-destructive">{data.error}</div>
  const board = data.data?.board ?? []
  if (!board.length) return <EmptyState title="No entries yet" hint="Keep learning and syncing your progress — the board fills itself." />
  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <p className="text-[11px] text-muted-foreground mb-3">
          Ranked by synced effort, not by show. Only names, roles, and learning summaries are visible — no emails, no contact details.
        </p>
        <div className="space-y-1.5">
          {board.map((r) => (
            <div key={r.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm ${r.rank <= 3 ? 'border-gold/40' : ''}`}>
              <span className={`w-6 text-center font-semibold ${r.rank <= 3 ? 'text-gold' : 'text-muted-foreground'}`}>{r.rank}</span>
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{r.name}</div>
                <div className="text-[11px] text-muted-foreground">
                  {r.ayatCovered} ayat in hifz · {r.stablePassages} stable · 🔥 {r.streak}-day streak
                </div>
              </div>
              <Badge variant="outline" className="text-[10px]">{r.xp} XP</Badge>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
