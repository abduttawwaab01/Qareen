// Verified word-by-word helpers for the reader.
//
// The bundled files under public/app/data/wbw come from the same snapshot the
// mobile app ships: 77,430 aligned glosses + transliterations and word audio
// positions. Array indexes match the reader's space-split Uthmani tokenization
// after the embedded Bismillah prefix is removed; Quranic pause marks are null.

export type WbwData = {
  glosses: Record<string, (string | null)[]>
  transliterations: Record<string, (string | null)[]>
  audioPositions: Record<string, (number | null)[]>
}

type WbwFile = {
  ayahs: Record<string, (string | null)[]>
  audio?: Record<string, (number | null)[]>
}

let cached: Promise<WbwData> | null = null

async function loadFile(path: string): Promise<WbwFile> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`Could not load ${path}`)
  return res.json() as Promise<WbwFile>
}

export function loadWbwData(): Promise<WbwData> {
  if (!cached) {
    cached = Promise.all([
      loadFile('/app/data/wbw/en.sahih.json'),
      loadFile('/app/data/wbw/en.transliteration.json'),
    ]).then(([gloss, translit]) => ({
      glosses: gloss.ayahs,
      transliterations: translit.ayahs,
      audioPositions: gloss.audio ?? {},
    }))
    cached.catch(() => { cached = null })
  }
  return cached
}

function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

/** Quran Foundation word-audio path, resolved to the current CDN host. */
export function wordAudioUrl(surahId: number, ayahNumber: number, position: number): string {
  return `https://audio.qurancdn.com/wbw/${pad3(surahId)}_${pad3(ayahNumber)}_${pad3(position)}.mp3`
}

export function wordDetail(data: WbwData | null, surahId: number, ayahNumber: number, index: number) {
  const key = `${surahId}:${ayahNumber}`
  const position = data?.audioPositions[key]?.[index] ?? null
  return {
    meaning: data?.glosses[key]?.[index] ?? null,
    transliteration: data?.transliterations[key]?.[index] ?? null,
    audioUrl: typeof position === 'number' ? wordAudioUrl(surahId, ayahNumber, position) : null,
  }
}

/** Split a displayed ayah into tokens that align with the WBW arrays. */
export function alignedTokens(text: string): string[] {
  return text.split(/\s+/).filter(Boolean)
}

// One shared audio element for word-by-word pronunciation, kept outside React
// render so switching words never leaks or overlaps playback.
let wordAudio: HTMLAudioElement | null = null

export function stopWordAudio() {
  if (wordAudio) {
    wordAudio.pause()
    wordAudio.removeAttribute('src')
  }
}

export function playWordAudio(url: string, onState: (state: 'playing' | 'ended' | 'error') => void) {
  stopWordAudio()
  const el = wordAudio ?? new Audio()
  wordAudio = el
  el.src = url
  el.currentTime = 0
  el.addEventListener('ended', () => onState('ended'), { once: true })
  el.addEventListener('error', () => onState('error'), { once: true })
  onState('playing')
  el.play().catch(() => onState('error'))
}
