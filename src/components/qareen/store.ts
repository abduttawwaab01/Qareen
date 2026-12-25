'use client'

// Qareen client state: session/preferences + persistent audio player (zustand).
import { create } from 'zustand'
import { apiGet, apiPost } from './api'

// ───────────────────────── types ─────────────────────────

export type User = {
  id: string
  email: string
  name: string | null
  role: string
  locale: string
  emailVerified: boolean
  isSuperAdmin?: boolean
  teacherStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED'
  memberTier?: 'STANDARD' | 'UPGRADED'
}

export type Prefs = {
  theme: 'light' | 'dark' | 'system'
  interfaceLanguage: string
  arabicFont: 'scheherazade' | 'amiri' | 'amiri-quran'
  arabicFontSize: number
  arabicLineHeight: number
  recitationMode: 'continuous' | 'ayah'
  showTranslation: boolean
  translationCodes: string[]
  showTransliteration: boolean
  wordByWordEnabled: boolean
  bismillahOnLoad: boolean
  tajweed: boolean
  readerTheme: 'ivory' | 'parchment' | 'night'
  defaultReciter: string
  arabicProficiency: string
  focusAreas: string[]
  dailyMinutesGoal: number
  dailyAyatMemorizeGoal: number
  dailyAyatReadGoal: number
  gamificationEnabled: boolean
  quizScope: 'auto' | 'all' | 'review' | 'surah' | 'juz' | 'custom'
  quizSurah: number
  quizJuz: number
  quizFromSurah: number
  quizToSurah: number
  quizLength: number
  quizDifficulty: 'beginner' | 'intermediate' | 'advanced'
  onboardedAt: string | null
}

export const DEFAULT_PREFS: Prefs = {
  theme: 'system',
  interfaceLanguage: 'en',
  arabicFont: 'scheherazade',
  arabicFontSize: 32,
  arabicLineHeight: 200,
  recitationMode: 'continuous',
  showTranslation: true,
  translationCodes: ['en.sahih'],
  showTransliteration: false,
  wordByWordEnabled: true,
  bismillahOnLoad: true,
  tajweed: false,
  readerTheme: 'ivory',
  defaultReciter: 'Husary_Muallim_128kbps',
  arabicProficiency: 'beginner',
  focusAreas: ['reading', 'memorization', 'tajweed', 'understanding'],
  dailyMinutesGoal: 20,
  dailyAyatMemorizeGoal: 5,
  dailyAyatReadGoal: 20,
  gamificationEnabled: true,
  quizScope: 'auto',
  quizSurah: 1,
  quizJuz: 30,
  quizFromSurah: 1,
  quizToSurah: 114,
  quizLength: 10,
  quizDifficulty: 'beginner',
  onboardedAt: null,
}

export type Track = { surahId: number; ayahNumber: number; label: string; surahLevel?: boolean; url?: string; title?: string }

type RepeatMode = 'off' | 'ayah' | 'queue'

export type ReciterInfo = {
  id: string
  name: string
  style?: string
  attribution?: string
  source?: string
  riwayah?: string
  language?: string
  level?: string
  urlTemplate?: string | null
  folder?: string | null
  slug?: string | null
  surahCount?: number | null
  surahList?: number[] | null
  items?: { surah: number; url: string; title?: string }[] | null
  tracks?: { id: string; title: string; surahId?: number | null; ayahNumber?: number | null; url?: string | null; durationSec?: number | null }[] | null
  custom?: boolean
  country?: string | null
  mushaf?: string | null
  bitrate?: string | null
  verified?: boolean
}

type PlayerState = {
  reciter: string
  reciterName: string
  queue: Track[]
  index: number
  playing: boolean
  loading: boolean
  position: number
  duration: number
  speed: number
  repeatMode: RepeatMode
  ayahRepeatTarget: number
  ayahRepeatLeft: number
  queueRepeatTarget: number
  queueRepeatLeft: number
  sleepMinutes: number
  sleepUntil: number | null
  lastPlayedReciter: string | null
  notice: string | null
  // actions
  init: () => void
  playTracks: (tracks: Track[], startIndex?: number, opts?: { reciter?: string; reciterName?: string }) => void
  toggle: () => void
  next: () => void
  prev: () => void
  stop: () => void
  seek: (t: number) => void
  setSpeed: (s: number) => void
  setReciter: (id: string, name: string) => void
  setRepeat: (mode: RepeatMode, target?: number) => void
  setSleep: (minutes: number) => void
  clearNotice: () => void
}

let audioEl: HTMLAudioElement | null = null

function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

export function audioUrlFor(reciter: string, surahId: number, ayahNumber: number): string {
  // `reciter` here may be an EveryAyah folder OR a reciter id; caller should prefer resolveTrackUrl.
  const folder = reciter.startsWith('ea:') ? reciter.slice(3) : reciter
  return `https://everyayah.com/data/${folder}/${pad3(surahId)}${pad3(ayahNumber)}.mp3`
}

function getReciterInfo(id: string): ReciterInfo | undefined {
  return useSession.getState().reciters.find((r) => r.id === id)
}

export function resolveTrackUrl(reciterId: string, track: Track): string | null {
  // Explicit per-track URL (custom recitation / podcast episode / upload).
  if (track.url) return track.url
  const r = getReciterInfo(reciterId)
  if (!r) {
    // legacy: treat as EveryAyah folder
    if (!track.surahLevel) return audioUrlFor(reciterId, track.surahId, track.ayahNumber)
    return null
  }
  if (r.custom && Array.isArray(r.tracks)) {
    const exact = r.tracks.find((t) => t.url && t.surahId === track.surahId && (track.ayahNumber ? t.ayahNumber === track.ayahNumber : !t.ayahNumber))
    const bySurah = r.tracks.find((t) => t.url && t.surahId === track.surahId)
    const byAyah = r.tracks.find((t) => t.url && t.ayahNumber === track.ayahNumber)
    const single = r.tracks.length === 1 ? r.tracks[0] : null
    const found = exact || bySurah || byAyah || single
    if (found?.url) return found.url
  }
  if (r.source === 'everyayah') {
    const folder = r.folder || (r.id.startsWith('ea:') ? r.id.slice(3) : r.id)
    return `https://everyayah.com/data/${folder}/${pad3(track.surahId)}${pad3(track.ayahNumber)}.mp3`
  }
  // surah-level sources (qurancentral/mp3quran/featured)
  if (r.source === 'qurancentral' || r.source === 'mp3quran') {
    const tpl = r.urlTemplate || ''
    if (!tpl) return null
    return tpl.replace('SSS', pad3(track.surahId))
  }
  if (Array.isArray(r.items)) {
    const item = r.items.find((it) => Number(it.surah) === Number(track.surahId))
    return item?.url ?? null
  }
  if (typeof r.urlTemplate === 'string' && r.urlTemplate.includes('SSS')) {
    return r.urlTemplate.replace('SSS', pad3(track.surahId)).replace('AAA', pad3(track.ayahNumber))
  }
  // fallback to everyayah-style if it looks like a folder
  if (!track.surahLevel && r.folder) return `https://everyayah.com/data/${r.folder}/${pad3(track.surahId)}${pad3(track.ayahNumber)}.mp3`
  return null
}

export function isAyahLevelReciter(reciterId: string): boolean {
  const r = getReciterInfo(reciterId)
  if (!r) return !reciterId.includes(':') || reciterId.startsWith('ea:') // legacy folder
  if (r.custom) return r.level !== 'surah' // keep custom recitations / podcast episodes as individual queue items
  return r.level === 'ayah' || r.source === 'everyayah'
}

function ensureAudio(get: () => PlayerState, set: (p: Partial<PlayerState>) => void): HTMLAudioElement {
  if (audioEl) return audioEl
  audioEl = new Audio()
  audioEl.preload = 'auto'

  const tick = () => set({ position: audioEl!.currentTime })
  audioEl.addEventListener('timeupdate', () => {
    const st = get()
    if (st.sleepUntil && Date.now() > st.sleepUntil) {
      audioEl!.pause()
      set({ playing: false, sleepUntil: null })
    }
    tick()
  })
  audioEl.addEventListener('loadedmetadata', () => set({ duration: audioEl!.duration || 0, loading: false }))
  audioEl.addEventListener('waiting', () => set({ loading: true }))
  audioEl.addEventListener('playing', () => set({ loading: false, playing: true }))
  audioEl.addEventListener('pause', () => set({ playing: false }))
  audioEl.addEventListener('ended', () => {
    const st = get()
    // single-ayah repeat
    if (st.repeatMode === 'ayah' && st.ayahRepeatLeft > 1) {
      st.ayahRepeatLeft -= 1
      set({ ayahRepeatLeft: st.ayahRepeatLeft, position: 0 })
      audioEl!.currentTime = 0
      void audioEl!.play()
      return
    }
    // advance
    const atEnd = st.index >= st.queue.length - 1
    if (!atEnd) {
      set({ ayahRepeatLeft: st.ayahRepeatTarget, index: st.index + 1 })
      playCurrent(get, set)
    } else if (st.repeatMode === 'queue' && st.queueRepeatLeft > 1) {
      set({ queueRepeatLeft: st.queueRepeatLeft - 1, ayahRepeatLeft: st.ayahRepeatTarget, index: 0 })
      playCurrent(get, set)
    } else {
      set({ playing: false, ayahRepeatLeft: st.ayahRepeatTarget, queueRepeatLeft: st.queueRepeatTarget })
    }
  })
  audioEl.addEventListener('error', () => {
    const st = get()
    set({ loading: false, playing: false })
    // graceful skip on broken file after a short pause
    if (st.queue.length > 0 && 'mediaSession' in navigator) {
      console.warn('[qareen-player] audio load error for', st.queue[st.index]?.label)
    }
  })
  // Media Session (lock-screen controls)
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => get().toggle())
    navigator.mediaSession.setActionHandler('pause', () => get().toggle())
    navigator.mediaSession.setActionHandler('nexttrack', () => get().next())
    navigator.mediaSession.setActionHandler('previoustrack', () => get().prev())
  }
  return audioEl
}

function playCurrent(get: () => PlayerState, set: (p: Partial<PlayerState>) => void) {
  const st = get()
  const track = st.queue[st.index]
  if (!track) return
  const url = resolveTrackUrl(st.reciter, track)
  if (!url) {
    // skip to next playable track
    const nextIdx = st.queue.findIndex((t, i) => i > st.index && !!resolveTrackUrl(st.reciter, t))
    if (nextIdx >= 0) {
      set({ index: nextIdx, notice: 'This reciter has no audio for that surah. Skipping.' })
      playCurrent(get, set)
    } else {
      set({ loading: false, playing: false, notice: 'Audio not available for this selection with the chosen reciter.' })
    }
    return
  }
  const el = ensureAudio(get, set)
  el.src = url
  el.playbackRate = st.speed
  set({ loading: true, playing: true, position: 0, duration: 0 })
  el.play().catch(() => set({ playing: false, loading: false }))
  updateMediaSession(st, set)
}

function updateMediaSession(st: PlayerState, set: (p: Partial<PlayerState>) => void) {
  if (!('mediaSession' in navigator)) return
  const track = st.queue[st.index]
  if (!track) return
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.label,
    artist: st.reciterName || 'Qareen',
    album: 'Qareen — Qur\'an Recitation',
  })
  set({})
}

export const usePlayer = create<PlayerState>((set, get) => ({
  reciter: 'Husary_Muallim_128kbps',
  reciterName: 'Mahmoud Khalil Al-Husary (Muallim)',
  queue: [],
  index: 0,
  playing: false,
  loading: false,
  position: 0,
  duration: 0,
  speed: 1,
  repeatMode: 'off',
  ayahRepeatTarget: 1,
  ayahRepeatLeft: 1,
  queueRepeatTarget: 1,
  queueRepeatLeft: 1,
  sleepMinutes: 0,
  sleepUntil: null,
  lastPlayedReciter: null,
  notice: null,
  init: () => ensureAudio(get, set),
  playTracks: (tracks, startIndex = 0, opts) => {
    if (!tracks.length) return
    const reciterId = opts?.reciter ?? get().reciter
    let finalTracks = tracks
    let finalIndex = Math.max(0, Math.min(startIndex, tracks.length - 1))
    let notice: string | null = null
    if (!isAyahLevelReciter(reciterId)) {
      // collapse to one track per surah (surah-level audio cannot sync ayat)
      const seen = new Set<number>()
      const collapsed: Track[] = []
      let collapsedIndex = 0
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i]
        if (seen.has(t.surahId)) continue
        seen.add(t.surahId)
        if (i <= finalIndex) collapsedIndex = collapsed.length
        collapsed.push({ surahId: t.surahId, ayahNumber: 1, label: `Surah ${t.surahId} (full surah audio)`, surahLevel: true })
      }
      finalTracks = collapsed.length ? collapsed : tracks
      finalIndex = Math.min(collapsedIndex, finalTracks.length - 1)
      notice = 'This reciter provides full-surah audio (no per-ayah highlighting).'
    }
    const patch: Partial<PlayerState> = {
      queue: finalTracks,
      index: finalIndex,
      ayahRepeatLeft: get().ayahRepeatTarget,
      queueRepeatLeft: get().queueRepeatTarget,
      notice,
    }
    if (opts?.reciter) patch.reciter = opts.reciter
    if (opts?.reciterName) patch.reciterName = opts.reciterName
    if (opts?.reciter || opts?.reciterName) patch.lastPlayedReciter = opts?.reciter ?? get().reciter
    set(patch)
    playCurrent(get, set)
  },
  toggle: () => {
    const el = ensureAudio(get, set)
    const st = get()
    if (!st.queue.length) return
    if (st.playing) {
      el.pause()
      set({ playing: false })
    } else {
      el.play().catch(() => set({ playing: false }))
      set({ playing: true })
    }
  },
  next: () => {
    const st = get()
    if (st.index < st.queue.length - 1) {
      set({ index: st.index + 1, ayahRepeatLeft: st.ayahRepeatTarget })
      playCurrent(get, set)
    }
  },
  prev: () => {
    const st = get()
    if (st.index > 0) {
      set({ index: st.index - 1, ayahRepeatLeft: st.ayahRepeatTarget })
      playCurrent(get, set)
    } else {
      const el = ensureAudio(get, set)
      el.currentTime = 0
    }
  },
  stop: () => {
    const el = ensureAudio(get, set)
    el.pause()
    el.currentTime = 0
    el.removeAttribute('src')
    el.load()
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none'
      navigator.mediaSession.metadata = null
    }
    set({ playing: false, loading: false, queue: [], index: 0, position: 0, duration: 0 })
  },
  seek: (t) => {
    const el = ensureAudio(get, set)
    el.currentTime = t
    set({ position: t })
  },
  setSpeed: (s) => {
    const el = ensureAudio(get, set)
    el.playbackRate = s
    set({ speed: s })
  },
  setReciter: (id, name) => set({ reciter: id, reciterName: name, lastPlayedReciter: id }),
  setRepeat: (mode, target = 1) =>
    set({
      repeatMode: mode,
      ayahRepeatTarget: target,
      ayahRepeatLeft: target,
      queueRepeatTarget: mode === 'queue' ? target : 1,
      queueRepeatLeft: mode === 'queue' ? target : 1,
    }),
  setSleep: (minutes) => set({ sleepMinutes: minutes, sleepUntil: minutes > 0 ? Date.now() + minutes * 60000 : null }),
  clearNotice: () => set({ notice: null }),
}))

// ───────────────────────── session & preferences ─────────────────────────

type SessionState = {
  ready: boolean
  user: User | null
  prefs: Prefs
  reciters: ReciterInfo[]
  replacedReciters: Record<string, string>
  bootstrap: () => Promise<void>
  setAuthed: (user: User, prefs?: Partial<Prefs>) => void
  logout: () => Promise<void>
  savePrefs: (patch: Partial<Prefs>) => Promise<void>
  refreshPrefs: () => Promise<void>
}

export const useSession = create<SessionState>((set, get) => ({
  ready: false,
  user: null,
  prefs: DEFAULT_PREFS,
  reciters: [],
  replacedReciters: {},
  bootstrap: async () => {
    try {
      const [meRes, recRes] = await Promise.allSettled([
        apiGet<{ user: User | null; prefs: Partial<Prefs> | null }>('/auth/me'),
        apiGet<{ reciters: ReciterInfo[]; replaced?: Record<string, string> }>('/audio/reciters'),
      ])
      const existingUser = get().user
      const existingPrefs = get().prefs
      const me = meRes.status === 'fulfilled'
        ? meRes.value
        : (existingUser ? { user: existingUser, prefs: existingPrefs } : { user: null, prefs: null })
      const recResOk = recRes.status === 'fulfilled' ? recRes.value : { reciters: [] as ReciterInfo[], replaced: {} as Record<string, string> }
      const reciters = recResOk.reciters ?? []
      const replaced = recResOk.replaced ?? {}
      let prefs = me.prefs ? { ...DEFAULT_PREFS, ...me.prefs } : DEFAULT_PREFS
      // migrate dead/renamed reciter ids
      if (prefs.defaultReciter && replaced[prefs.defaultReciter]) {
        prefs = { ...prefs, defaultReciter: replaced[prefs.defaultReciter] }
      }
      // if stored id is a legacy EveryAyah folder (no prefix) try to map to ea: folder id
      if (prefs.defaultReciter && !prefs.defaultReciter.includes(':')) {
        const eaId = `ea:${prefs.defaultReciter}`
        if (reciters.some((r) => r.id === eaId)) prefs = { ...prefs, defaultReciter: eaId }
      }
      set({
        user: me.user ?? null,
        prefs,
        reciters,
        replacedReciters: replaced,
        ready: true,
      })
    } catch {
      set({ ready: true })
    }
    // sync player reciter with prefs
    const { prefs } = get()
    const r = get().reciters.find((x) => x.id === prefs.defaultReciter)
    if (r) usePlayer.getState().setReciter(r.id, r.name)
  },
  setAuthed: (user, prefs) => set({ user, prefs: prefs ? { ...DEFAULT_PREFS, ...prefs } : get().prefs }),
  logout: async () => {
    await apiPost('/auth/logout').catch(() => {})
    set({ user: null, prefs: DEFAULT_PREFS })
  },
  refreshPrefs: async () => {
    const me = await apiGet<{ user: User | null; prefs: Partial<Prefs> | null }>('/auth/me')
    if (me.prefs) set({ prefs: { ...DEFAULT_PREFS, ...me.prefs } })
  },
  savePrefs: async (patch) => {
    const prev = get().prefs
    const merged = { ...prev, ...patch }
    set({ prefs: merged })
    try {
      await apiPost('/prefs', merged)
    } catch (e) {
      set({ prefs: prev })
      console.error('savePrefs failed', e)
    }
  },
}))
