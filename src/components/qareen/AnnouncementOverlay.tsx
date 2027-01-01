'use client'

// AnnouncementOverlay — the admin's rich announcement, delivered beautifully.
// When the admin publishes an announcement with a title, overlay art (image or
// video), a moving ticker line, and a theme, every signed-in member sees it
// once as an elegant full-screen overlay with a clear cancel (✕) button.
// Dismissals are remembered on this device so it never nags twice.
import { useEffect, useMemo, useState } from 'react'
import { apiGet } from './api'
import { useSession } from './store'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { FeedPost } from './views/Community'
import { subscribeAppEvent } from '@/lib/app-events'
import { postMediaUrl } from '@/lib/media-url'

const DISMISSED_KEY = 'qareen-dismissed-announcements'
const POLL_MS = 5 * 60 * 1000

type Theme = 'emerald' | 'gold' | 'night' | 'rose'

const THEMES: Record<Theme, { frame: string; head: string; marquee: string; btn: string }> = {
  emerald: {
    frame: 'border-emerald-400/50 qareen-holo',
    head: 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white',
    marquee: 'bg-emerald-700/15 text-emerald-950 dark:text-emerald-50 border-emerald-500/30',
    btn: 'qareen-button bg-emerald-700 hover:bg-emerald-700 text-white',
  },
  gold: {
    frame: 'border-gold/60 qareen-holo',
    head: 'bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-600 text-white',
    marquee: 'bg-gold/15 text-foreground border-gold/40',
    btn: 'qareen-gold-button bg-[var(--gold-solid)] hover:bg-[var(--gold-solid)] text-white',
  },
  night: {
    frame: 'border-slate-500/50 qareen-holo',
    head: 'bg-gradient-to-r from-slate-800 via-slate-700 to-slate-900 text-slate-100',
    marquee: 'bg-slate-700/15 text-slate-900 dark:text-slate-100 border-slate-600/30',
    btn: 'bg-slate-800 hover:bg-slate-900 text-white',
  },
  rose: {
    frame: 'border-rose-500/50 qareen-holo',
    head: 'bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 text-white',
    marquee: 'bg-rose-600/15 text-rose-950 dark:text-rose-50 border-rose-600/30',
    btn: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
}

function announcementDismissKey(post: FeedPost): string {
  const editedAt = post.meta && typeof post.meta.editedAt === 'string' ? post.meta.editedAt : ''
  return editedAt ? `${post.id}@${editedAt}` : post.id
}

function readDismissed(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]')
    return Array.isArray(raw) ? raw.slice(-50) : []
  } catch {
    return []
  }
}

export function AnnouncementOverlay() {
  const { user, ready } = useSession()
  const [posts, setPosts] = useState<FeedPost[] | null>(null)
  const [dismissed, setDismissed] = useState<string[]>([])

  useEffect(() => {
    if (!ready || !user) return
    let alive = true
    async function load() {
      try {
        const d = await apiGet<{ posts: FeedPost[] }>('/community/posts?announcementsOnly=1')
        if (alive) setPosts(d.posts ?? [])
      } catch {
        /* offline is fine */
      }
    }
    void load()
    setDismissed(readDismissed())
    const id = window.setInterval(load, POLL_MS)
    const unsubscribe = subscribeAppEvent('announcements', () => {
      setDismissed(readDismissed())
      void load()
    })
    return () => {
      alive = false
      window.clearInterval(id)
      unsubscribe()
    }
  }, [ready, user?.id])

  // the newest announcement this device has not dismissed. Editing an
  // announcement stamps meta.editedAt, which makes the revised overlay appear
  // once more even though the post id stays the same.
  const current = useMemo(() => {
    if (!posts) return null
    return posts.find((p) => !dismissed.includes(announcementDismissKey(p))) ?? null
  }, [posts, dismissed])

  function dismiss() {
    if (!current) return
    const next = [...dismissed, announcementDismissKey(current)].slice(-50)
    setDismissed(next)
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  if (!current) return null

  const meta = current.meta || {}
  const theme: Theme = THEMES[(meta.theme as Theme)] ? (meta.theme as Theme) : 'emerald'
  const t = THEMES[theme]
  const title = typeof meta.title === 'string' ? meta.title : ''
  const marquee = typeof meta.marquee === 'string' ? meta.marquee : ''
  const mediaKind = current.media?.kind
  const editedAt = typeof meta.editedAt === 'string' ? meta.editedAt : ''
  const mediaUrl = current.media
    ? postMediaUrl(current.id, editedAt || current.media.id || '0')
    : ''

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Announcement">
      <button className="absolute inset-0 bg-black/70 backdrop-blur-sm" aria-label="Close announcement" onClick={dismiss} />
      <div className={cn('qareen-fade-up relative w-[min(560px,100%)] max-h-[88vh] overflow-y-auto scroll-elegant rounded-3xl border-2 bg-card/95 backdrop-blur text-card-foreground shadow-2xl', t.frame)}>
        {/* cancel button */}
        <button
          onClick={dismiss}
          aria-label="Cancel and close announcement"
          className="absolute top-3 right-3 z-10 rounded-full bg-black/35 hover:bg-black/55 text-white w-9 h-9 flex items-center justify-center text-lg leading-none transition-all hover:scale-105"
        >
          ✕
        </button>

        {/* header band */}
        <div className={cn('px-6 pt-6 pb-4 text-center', title ? t.head : '')}>
          <div className="text-[10px] uppercase tracking-widest opacity-80 mb-1">Announcement from the admin</div>
          {title ? (
            <h2 className="text-xl font-semibold leading-snug">{title}</h2>
          ) : (
            <div className="flex items-center justify-center gap-2 text-lg font-semibold">
              <span aria-hidden>📢</span> Community announcement
            </div>
          )}
        </div>

        {/* overlay art */}
        {current.media && mediaKind === 'image' && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaUrl} alt="" className="w-full max-h-72 object-cover" />
        )}
        {current.media && mediaKind === 'video' && (
          <video src={mediaUrl} controls autoPlay muted playsInline className="w-full max-h-72 bg-black" />
        )}

        {/* message */}
        <div className="px-6 py-4">
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-center">{current.body}</p>
        </div>

        {/* moving ticker */}
        {marquee && (
          <div className={cn('mx-4 mb-4 overflow-hidden rounded-xl border px-0 py-2', t.marquee)}>
            <div className="qareen-marquee whitespace-nowrap text-sm font-medium px-4">
              {marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {marquee} &nbsp;&nbsp;•&nbsp;&nbsp; {marquee}
            </div>
          </div>
        )}

        <div className="px-6 pb-6 flex flex-col items-center gap-2">
          <Button className={cn('w-full max-w-xs', t.btn)} onClick={dismiss}>Barak Allah fik — close</Button>
          <span className="text-[10px] text-muted-foreground">This announcement will not show again on this device.</span>
        </div>
      </div>
    </div>
  )
}
