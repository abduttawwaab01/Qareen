'use client'

// Qareen app shell — theme, session bootstrap, hash routing, nav, persistent player.
import { useEffect, useState } from 'react'
import { RouterProvider, useRouter, hrefFor } from './router'
import { useSession, usePlayer } from './store'
import { readFocusLock, isFocusActive } from './hifzFocus'
import { playBismillahOnOpen } from './bismillah'
import PlayerDock from './PlayerDock'
import Landing from './views/Landing'
import Auth from './views/Auth'
import Onboarding from './views/Onboarding'
import Dashboard from './views/Dashboard'
import QuranIndex from './views/QuranIndex'
import Reader from './views/Reader'
import AudioLibrary from './views/AudioLibrary'
import Hifz from './views/Hifz'
import HifzSession from './views/HifzSession'
import HifzReview from './views/HifzReview'
import Quiz from './views/Quiz'
import Tajweed from './views/Tajweed'
import Search from './views/Search'
import Community from './views/Community'
import Feedback from './views/Feedback'
import { Bookmarks, Notes, TafsirHub, Progress } from './views/Misc'
import { Recite, Notifications, Settings, Downloads, Privacy } from './views/Account'
import { Teacher, Classroom, StudentClasses, ParentDashboard } from './views/Classroom'
import { Admin as AdminPanel } from './views/AdminPanel'
import ControlCenter from './views/ControlCenter'
import Certificate from './views/Certificate'
import LiveClasses from './views/LiveClasses'
import { DonationNudge } from './DonationNudge'
import { AnnouncementOverlay } from './AnnouncementOverlay'
import { ReminderRuntime } from './InAppReminders'
import { ReminderPrompt } from './ReminderPrompt'
import { Spinner } from './ui'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { applyTheme, currentTheme, getStoredTheme, isDarkTheme, setThemeChoice, THEME_EVENT, type ThemeChoice } from '@/lib/theme'

const NAV = [
  { path: '/dashboard', label: 'Home', icon: '⌂' },
  { path: '/quran', label: "Qur'an", icon: '❈' },
  { path: '/audio', label: 'Audio', icon: '♫' },
  { path: '/hifz', label: 'Hifz', icon: '❖' },
  { path: '/quiz', label: 'Quiz', icon: '✓' },
]

const SIDE = [
  ...NAV,
  { path: '/tajweed', label: 'Tajweed Academy', icon: '☾' },
  { path: '/community', label: 'Community', icon: '🤝' },
  { path: '/live', label: 'Live classes', icon: '🎥' },
  { path: '/feedback', label: 'Feedback', icon: '✉' },
  { path: '/my-classes', label: 'My classes', icon: '🎒' },
  { path: '/tafsir', label: 'Understanding', icon: '◉' },
  { path: '/recite', label: 'Recite studio', icon: '♪' },
  { path: '/search', label: 'Search', icon: '⌕' },
  { path: '/bookmarks', label: 'Bookmarks', icon: '★' },
  { path: '/notes', label: 'Notes', icon: '✎' },
  { path: '/progress', label: 'Progress', icon: '▲' },
  { path: '/notifications', label: 'Reminders', icon: '☎' },
  { path: '/downloads', label: 'Offline', icon: '⇩' },
  { path: '/settings', label: 'Settings', icon: '⚙' },
  { path: '/admin/control', label: 'Control Center', icon: '🛡' },
]

function Shell() {
  const { route, navigate, replace } = useRouter()
  const { ready, user, prefs, reciters } = useSession()
  const dockVisible = usePlayer((s) => s.queue.length > 0)
  const [focusLocked, setFocusLocked] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  useEffect(() => { setMobileNavOpen(false) }, [route.path])
  useEffect(() => {
    const sync = () => setFocusLocked(isFocusActive(readFocusLock()))
    sync()
    window.addEventListener('qareen:focus-lock', sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener('qareen:focus-lock', sync); window.removeEventListener('storage', sync) }
  }, [])

  const [themeChoice, setThemeChoiceState] = useState<ThemeChoice>('light')

  // Theme sync: this device's explicit choice wins; otherwise use account prefs.
  useEffect(() => {
    const apply = () => {
      const choice = getStoredTheme() ?? prefs.theme ?? 'light'
      applyTheme(choice)
      setThemeChoiceState(choice)
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    window.addEventListener(THEME_EVENT, apply)
    window.addEventListener('storage', apply)
    return () => {
      mq.removeEventListener('change', apply)
      window.removeEventListener(THEME_EVENT, apply)
      window.removeEventListener('storage', apply)
    }
  }, [prefs.theme])

  function toggleTheme() {
    const choice: ThemeChoice = isDarkTheme(getStoredTheme() ?? prefs.theme ?? 'light') ? 'light' : 'dark'
    setThemeChoice(choice)
    if (user && user.role !== 'GUEST') {
      void useSession.getState().savePrefs({ theme: choice }).catch(() => {})
    }
  }

  // player reciter from prefs once reciters load
  useEffect(() => {
    if (reciters.length && prefs.defaultReciter) {
      const r = reciters.find((x) => x.id === prefs.defaultReciter)
      if (r) {
        import('./store').then((m) => m.usePlayer.getState().setReciter(r.id, r.name))
      }
    }
  }, [reciters, prefs.defaultReciter])

  // Basmala in Husary's voice once on app open / sign-in
  useEffect(() => {
    if (!ready) return
    playBismillahOnOpen(prefs.bismillahOnLoad, usePlayer.getState().playing)
  }, [ready, user?.id, prefs.bismillahOnLoad])

  // Never trap a logged-out user in focus mode. Focus lock only applies when authenticated.
  useEffect(() => {
    if (!ready) return
    if (!user || user.role === 'GUEST') {
      if (readFocusLock()) {
        try { localStorage.removeItem('qareen:hifz-focus') } catch {}
        setFocusLocked(false)
        window.dispatchEvent(new CustomEvent('qareen:focus-lock'))
      }
    }
  }, [ready, user])

  if (!ready) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
        <div className="text-2xl font-semibold text-primary">قرين</div>
        <Spinner />
      </div>
    )
  }

  const p = route.path
  const authed = !!user && user.role !== 'GUEST'
  const isAdmin = !!user && (user.role === 'ADMIN' || !!user.isSuperAdmin)
  const focusActive = focusLocked && authed

  // route guards
  const needsAuth = ['/hifz', '/quiz/results', '/settings', '/progress', '/bookmarks', '/notes', '/notifications', '/downloads', '/privacy', '/recite', '/onboarding', '/live'].some((x) => p.startsWith(x))
  if (needsAuth && !authed && p !== '/quiz') {
    // gentle redirect for auth-only areas (readers/audio/tajweed/search stay public)
    if (['/settings', '/progress', '/bookmarks', '/notes', '/notifications', '/downloads', '/privacy', '/onboarding'].includes(p)) {
      if (p !== '/auth/signin') {
        replace('/auth/signin')
        return null
      }
    }
  }

  function view() {
    // auth
    if (p === '/auth/signin') return <Auth mode="signin" />
    if (p === '/auth/register') return <Auth mode="register" />
    if (p === '/auth/reset') return <Auth mode="reset" />
    if (p === '/onboarding') return <Onboarding />
    // core
    if (p === '/' || p === '') return <Landing />
    if (p === '/dashboard') return <Dashboard />
    if (p === '/quran') return <QuranIndex />
    {
      const m = p.match(/^\/quran\/(\d+)(?:\/(\d+))?$/)
      if (m) {
        const surahId = Math.max(1, Math.min(114, Number(m[1])))
        return <Reader surahId={surahId} focusAyah={route.query.ayah ? Number(route.query.ayah) : m[2] ? Number(m[2]) : undefined} />
      }
    }
    if (p.startsWith('/juz/')) {
      const juz = Number(p.split('/')[2]) || 1
      return <QuranIndex />
    }
    if (p === '/audio') return <AudioLibrary />
    if (p === '/hifz') return <Hifz />
    if (p === '/hifz/session') return (
      <HifzSession
        key={`${route.query.passage ?? ''}|${route.query.free ?? ''}`}
        focusPassage={route.query.passage}
        freePractice={route.query.free === '1'}
      />
    )
    if (p === '/hifz/review') return <HifzReview />
    if (p === '/hifz/plan/new') return <Hifz />
    if (p === '/quiz') return <Quiz initialType={route.query.type} initialScope={route.query.scope ?? (route.query.surah ? `surah:${route.query.surah}` : undefined)} initialAyah={route.query.ayah} />
    if (p === '/quiz/run') return <Quiz initialType={route.query.type} initialScope={route.query.scope ?? (route.query.surah ? `surah:${route.query.surah}` : undefined)} initialAyah={route.query.ayah} />
    if (p === '/recite') return <Recite />
    if (p === '/community') return <Community />
    if (p === '/live') return <LiveClasses />
    if (p === '/feedback') return <Feedback />
    if (p === '/my-classes') return <StudentClasses />
    if (p === '/tajweed') return <Tajweed />
    {
      const m = p.match(/^\/tajweed\/(m\d+)\/(\d+)$/)
      if (m) return <Tajweed moduleKey={m[1]} lessonIndex={Number(m[2])} />
    }
    if (p === '/tafsir') return <TafsirHub />
    if (p === '/search') return <Search initialQuery={route.query.q} />
    if (p === '/bookmarks') return <Bookmarks />
    if (p === '/notes') return <Notes />
    if (p === '/progress') return <Progress />
    if (p === '/notifications') return <Notifications />
    if (p === '/settings') return <Settings />
    if (p === '/certificate') return <Certificate />
    if (p === '/downloads') return <Downloads />
    if (p === '/privacy') return <Privacy />
    if (p === '/teacher') return <Teacher />
    {
      const m = p.match(/^\/teacher\/class\/(.+)$/)
      if (m) return <Classroom classId={m[1]} />
    }
    if (p === '/parent') return <ParentDashboard />
    if (p === '/admin') return <AdminPanel />
    if (p === '/admin/control') return <ControlCenter />
    return <Landing />
  }

  const bareLayout = p === '/' || p.startsWith('/auth/') || p === '/onboarding'
  const darkNow = isDarkTheme(themeChoice)
  const themeToggle = (
    <button
      type="button"
      onClick={toggleTheme}
      className="h-8 px-2.5 rounded-lg border text-xs inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground hover:bg-muted/60"
      aria-label={darkNow ? 'Switch to light mode' : 'Switch to dark mode'}
      title={darkNow ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <span aria-hidden className="text-sm leading-none">{darkNow ? '☀' : '☾'}</span>
      <span className="hidden sm:inline">{darkNow ? 'Light' : 'Dark'}</span>
    </button>
  )

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ReminderRuntime />
      <ReminderPrompt />
      {bareLayout && <div className="fixed top-3 right-3 z-40 bg-background/90 backdrop-blur rounded-xl shadow-sm">{themeToggle}</div>}
      {!bareLayout && (
        <header className="qareen-topbar sticky top-0 z-30 border-b bg-background/90 backdrop-blur-xl">
          <div className="flex items-center gap-3 px-4 h-14 max-w-6xl mx-auto">
            {!focusActive && (
              <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                <SheetTrigger asChild>
                  <button className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border text-muted-foreground hover:bg-muted/60" aria-label="Open menu">
                    <span aria-hidden className="text-base leading-none">☰</span>
                  </button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[300px] max-w-[85vw] p-0">
                  <SheetHeader className="border-b px-4 py-3">
                    <SheetTitle className="text-primary text-base">قرين Qareen</SheetTitle>
                  </SheetHeader>
                  <nav className="flex flex-col gap-0.5 p-3 overflow-y-auto max-h-[calc(100dvh-4rem)]" aria-label="Mobile navigation">
                    {SIDE.filter((item) => item.path !== '/admin/control' || user?.isSuperAdmin || user?.role === 'ADMIN').map((item) => (
                      <a
                        key={item.path}
                        href={hrefFor(item.path)}
                        onClick={() => setMobileNavOpen(false)}
                        className={cn('qareen-nav-link rounded-xl px-3 py-2.5 text-sm flex items-center gap-3', p === item.path || p.startsWith(item.path + '/') ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}
                      >
                        <span aria-hidden className="w-5 text-center">{item.icon}</span> {item.label}
                      </a>
                    ))}
                    {user?.role === 'TEACHER' || isAdmin ? (
                      <a href={hrefFor('/teacher')} onClick={() => setMobileNavOpen(false)} className={cn('qareen-nav-link rounded-xl px-3 py-2.5 text-sm flex items-center gap-3 mt-2 border-t pt-3', p.startsWith('/teacher') ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                        <span aria-hidden className="w-5 text-center">🎓</span> Teacher
                      </a>
                    ) : null}
                    {user?.role !== 'TEACHER' && !isAdmin && user?.role !== 'PARENT' && authed ? (
                      <a href={hrefFor('/my-classes')} onClick={() => setMobileNavOpen(false)} className={cn('qareen-nav-link rounded-xl px-3 py-2.5 text-sm flex items-center gap-3 mt-2 border-t pt-3', p.startsWith('/my-classes') ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                        <span aria-hidden className="w-5 text-center">🎒</span> My classes
                      </a>
                    ) : null}
                    {user?.role === 'PARENT' ? (
                      <a href={hrefFor('/parent')} onClick={() => setMobileNavOpen(false)} className={cn('qareen-nav-link rounded-xl px-3 py-2.5 text-sm flex items-center gap-3', p === '/parent' ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                        <span aria-hidden className="w-5 text-center">👪</span> Parent
                      </a>
                    ) : null}
                    {isAdmin ? (
                      <a href={hrefFor('/admin')} onClick={() => setMobileNavOpen(false)} className={cn('qareen-nav-link rounded-xl px-3 py-2.5 text-sm flex items-center gap-3', p === '/admin' ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                        <span aria-hidden className="w-5 text-center">🛡</span> Admin
                      </a>
                    ) : null}
                  </nav>
                </SheetContent>
              </Sheet>
            )}
            <a href={hrefFor('/dashboard')} className="font-semibold text-primary shrink-0" aria-label="Qareen home">قرين <span className="hidden sm:inline">Qareen</span></a>
            <button
              className="flex-1 text-left text-sm text-muted-foreground rounded-full border px-3.5 py-1.5 hover:bg-muted/60"
              onClick={() => navigate('/search')}
              aria-label="Search the Qur'an"
            >
              <span className="hidden sm:inline">⌕ Search ayat, translations, references…</span>
              <span className="sm:hidden">⌕ Search…</span>
            </button>
            {themeToggle}
            <a href={hrefFor('/settings')} className="text-sm text-muted-foreground hover:text-foreground" aria-label="Settings">⚙</a>
            {authed ? (
              <button
                className="qareen-chip text-xs rounded-full bg-accent text-accent-foreground px-2.5 py-1.5 max-w-28 truncate"
                onClick={async () => {
                  const { useSession } = await import('./store')
                  await useSession.getState().logout()
                  window.location.hash = hrefFor('/')
                }}
                title={`${user?.email} — sign out`}
              >
                {user?.name ?? 'You'} ⏻
              </button>
            ) : (
              <a href={hrefFor('/auth/signin')} className="qareen-button text-xs rounded-full bg-primary text-white px-3 py-1.5">Sign in</a>
            )}
          </div>
        </header>
      )}

      <div className="flex flex-1">
        {!bareLayout && !focusActive && (
          <nav className="hidden lg:flex flex-col gap-0.5 w-56 shrink-0 border-r p-3" aria-label="Main navigation">
            {SIDE.filter((item) =>
              item.path !== '/admin/control' || user?.isSuperAdmin || user?.role === 'ADMIN'
            ).map((item) => (
              <a
                key={item.path}
                href={hrefFor(item.path)}
                className={cn('qareen-nav-link qareen-chip rounded-xl px-3 py-2 text-sm flex items-center gap-2.5', p === item.path || p.startsWith(item.path + '/') ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}
              >
                <span aria-hidden className="w-4 text-center">{item.icon}</span> {item.label}
              </a>
            ))}
            {user?.role === 'TEACHER' || isAdmin ? (
              <a href={hrefFor('/teacher')} className={cn('qareen-nav-link qareen-chip rounded-xl px-3 py-2 text-sm flex items-center gap-2.5 mt-2 border-t pt-3', p.startsWith('/teacher') ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                <span aria-hidden className="w-4 text-center">🎓</span> Teacher
              </a>
            ) : null}
            {user?.role !== 'TEACHER' && !isAdmin && user?.role !== 'PARENT' && authed ? (
              <a href={hrefFor('/my-classes')} className={cn('qareen-nav-link qareen-chip rounded-xl px-3 py-2 text-sm flex items-center gap-2.5 mt-2 border-t pt-3', p.startsWith('/my-classes') ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                <span aria-hidden className="w-4 text-center">🎒</span> My classes
              </a>
            ) : null}
            {user?.role === 'PARENT' ? (
              <a href={hrefFor('/parent')} className={cn('qareen-nav-link qareen-chip rounded-xl px-3 py-2 text-sm flex items-center gap-2.5', p === '/parent' ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                <span aria-hidden className="w-4 text-center">👪</span> Parent
              </a>
            ) : null}
            {isAdmin ? (
              <a href={hrefFor('/admin')} className={cn('qareen-nav-link qareen-chip rounded-xl px-3 py-2 text-sm flex items-center gap-2.5', p === '/admin' ? 'bg-accent text-primary font-medium' : 'text-muted-foreground hover:bg-muted/60')}>
                <span aria-hidden className="w-4 text-center">🛡</span> Admin
              </a>
            ) : null}
          </nav>
        )}

        <main
          className={cn(
            'flex-1 min-w-0',
            !bareLayout && !focusActive && dockVisible && 'pb-[calc(10.5rem+env(safe-area-inset-bottom,0px))] lg:pb-28',
            !bareLayout && !focusActive && !dockVisible && 'pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-6',
            !bareLayout && focusActive && dockVisible && 'pb-28 lg:pb-28',
            !bareLayout && focusActive && !dockVisible && 'pb-6',
          )}
          role="main"
        >
          {focusActive && (
            <div className="sticky top-0 z-30 border-b bg-gold/10 px-4 py-2 text-xs text-foreground qareen-sheen">
              <span className="font-medium">Focus mode active.</span> Finish this memorization session to unlock navigation. If you are stuck, an admin/support can reset this active session.
            </div>
          )}
          {view()}
        </main>
      </div>

      <PlayerDock />

      <DonationNudge />
      {authed && <AnnouncementOverlay />}

      {!bareLayout && !focusActive && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 backdrop-blur" aria-label="Bottom navigation" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
          <div className="grid grid-cols-5 h-16">
            {NAV.map((item) => (
              <a
                key={item.path}
                href={hrefFor(item.path)}
                className={cn('flex flex-col items-center justify-center gap-0.5 text-[10px]', p === item.path || p.startsWith(item.path + '/') ? 'text-primary font-medium' : 'text-muted-foreground')}
                aria-current={p === item.path ? 'page' : undefined}
              >
                <span aria-hidden className="text-base">{item.icon}</span>
                {item.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}

export default function QareenApp() {
  useEffect(() => {
    void useSession.getState().bootstrap()
  }, [])
  return (
    <RouterProvider>
      <Shell />
    </RouterProvider>
  )
}
