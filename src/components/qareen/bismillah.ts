// Plays the Basmala ("BismiLlahi Rahmani Rahim") in Al-Husary's voice once per
// browser session, gently and without interrupting an active recitation.
// Browsers often block autoplay until a gesture, so we retry on first interaction.

export const BISMILLAH_SOURCES = [
  'https://everyayah.com/data/Husary_128kbps/001001.mp3', // same recitation as the APK
  'https://everyayah.com/data/Husary_Muallim_128kbps/001001.mp3',
]

const PLAYED_KEY = 'qareen:bismillah-played'

let playedInMemory = false

export function playBismillahOnOpen(enabled: boolean, alreadyPlaying: boolean): () => void {
  if (!enabled || playedInMemory) return () => {}
  if (typeof window === 'undefined') return () => {}
  try {
    if (window.sessionStorage.getItem(PLAYED_KEY)) {
      playedInMemory = true
      return () => {}
    }
  } catch { /* private browsing */ }
  if (alreadyPlaying) {
    playedInMemory = true
    try { window.sessionStorage.setItem(PLAYED_KEY, '1') } catch { /* ignore */ }
    return () => {}
  }

  playedInMemory = true
  try { window.sessionStorage.setItem(PLAYED_KEY, '1') } catch { /* ignore */ }

  let srcIndex = 0
  let finished = false
  let listenersRemoved = false
  const audio = new Audio(BISMILLAH_SOURCES[srcIndex])
  audio.preload = 'auto'
  audio.volume = 1

  const removeGestureListeners = () => {
    if (listenersRemoved) return
    listenersRemoved = true
    window.removeEventListener('pointerdown', onGesture)
    window.removeEventListener('touchstart', onGesture)
    window.removeEventListener('keydown', onGesture)
    window.clearTimeout(expire)
  }

  const finish = () => {
    if (finished) return
    finished = true
    removeGestureListeners()
    audio.removeAttribute('src')
    audio.load()
  }

  const attempt = () => {
    if (finished) return
    audio.play().then(removeGestureListeners).catch(() => {
      // Autoplay blocked or source failed: try the next Husary recording, then wait for a gesture.
      if (finished) return
      if (srcIndex + 1 < BISMILLAH_SOURCES.length) {
        srcIndex += 1
        audio.src = BISMILLAH_SOURCES[srcIndex]
        void audio.play().then(removeGestureListeners).catch(() => { /* wait for gesture */ })
      }
    })
  }

  const onGesture = () => { attempt() }
  const expire = window.setTimeout(removeGestureListeners, 60_000)
  audio.addEventListener('ended', finish, { once: true })
  window.addEventListener('pointerdown', onGesture, { once: true, passive: true })
  window.addEventListener('touchstart', onGesture, { once: true, passive: true })
  window.addEventListener('keydown', onGesture, { once: true })
  attempt()

  return removeGestureListeners
}
