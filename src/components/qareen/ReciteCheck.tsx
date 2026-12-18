'use client'

// ReciteCheck — record your voice, compare with the reciter, and confirm
// whether the recitation is correct (word-by-word, honestly scored).
//
// Three things happen here, all optional and all local-first:
//  1. ▶ Play the reciter — reference audio via the shared player.
//  2. ● Record — a private take captured with MediaRecorder (never uploaded
//     unless the user later shares it themselves).
//  3. Verify — Chrome/Edge: live Arabic speech recognition aligned word-by-word
//     against the verified text, with per-word results and an accuracy score.
//     Other browsers: guided self-check — tap the words you stumbled on.
// Tajweed mastery remains the work of a qualified teacher; this panel is the
// practice mirror, not a judge.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { scoreRecitation, speechRecognitionAvailable, startSpeechSession, type ReciteScore, type ReciteSession } from '@/lib/recite-check'

type Phase = 'idle' | 'recording' | 'recording-verify' | 'done'

export function ReciteCheck({
  words,
  label,
  onPlayReference,
}: {
  words: string[]
  label: string
  onPlayReference: () => void
}) {
  const supported = speechRecognitionAvailable()
  const [phase, setPhase] = useState<Phase>('idle')
  const [takeUrl, setTakeUrl] = useState<string | null>(null)
  const [takeBlob, setTakeBlob] = useState<Blob | null>(null)
  const [secs, setSecs] = useState(0)
  const [partial, setPartial] = useState('')
  const [result, setResult] = useState<ReciteScore | null>(null)
  const [guidedMissed, setGuidedMissed] = useState<Set<number>>(new Set())
  const [guidedOpen, setGuidedOpen] = useState(false)

  const mrRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)
  const speechRef = useRef<ReciteSession | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
  }, [])

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  // stop everything if the panel unmounts mid-take
  useEffect(() => {
    return () => {
      clearTimer()
      try {
        mrRef.current?.stop()
      } catch {
        /* already stopped */
      }
      speechRef.current?.abort()
      cleanupStream()
    }
  }, [clearTimer, cleanupStream])

  function startTimer() {
    setSecs(0)
    clearTimer()
    timerRef.current = window.setInterval(() => setSecs((s) => s + 1), 1000)
  }

  function beginRecorder(withVerify: boolean) {
    chunksRef.current = []
    const mr = new MediaRecorder(streamRef.current!)
    mr.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
    }
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
      if (blob.size > 0) {
        setTakeBlob(blob)
        setTakeUrl(URL.createObjectURL(blob))
      }
      cleanupStream()
    }
    mrRef.current = mr
    mr.start(250)
    startTimer()
    setPhase(withVerify ? 'recording-verify' : 'recording')
  }

  async function record() {
    if (phase !== 'idle') return
    setResult(null)
    setPartial('')
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast.error('Recording is not supported in this browser/context. Use a modern browser over HTTPS.')
      return
    }
    if (typeof MediaRecorder === 'undefined') {
      toast.error('Audio recording is not supported in this browser.')
      return
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      beginRecorder(false)
    } catch (err) {
      console.warn('[ReciteCheck] record failed', err)
      toast.error('Microphone permission is needed to record your recitation')
      cleanupStream()
    }
  }

  async function stopRecorder(): Promise<void> {
    clearTimer()
    const mr = mrRef.current
    mrRef.current = null
    if (mr && mr.state !== 'inactive') {
      try {
        mr.stop()
      } catch {
        /* already stopped */
      }
    } else {
      cleanupStream()
    }
    setPhase('done')
  }

  /** Verify = record + (speech mode) live Arabic transcription, scored on stop. */
  async function verify() {
    if (phase !== 'idle') return
    setResult(null)
    setPartial('')
    setGuidedMissed(new Set())
    setGuidedOpen(false)
    if (!supported) {
      // guided fallback: recite aloud, then tap the words you missed
      setGuidedOpen(true)
      return
    }
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setGuidedOpen(true)
      toast('Live speech check unavailable here — use guided self-check below.')
      return
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      const session = startSpeechSession(setPartial, (m) => toast.error(m))
      speechRef.current = session
      await session.start()
      beginRecorder(true)
    } catch (err) {
      console.warn('[ReciteCheck] verify failed', err)
      cleanupStream()
      speechRef.current = null
      setGuidedOpen(true)
      toast.error('Could not start live verification. You can use guided self-check instead.')
    }
  }

  async function stopAndScore() {
    const session = speechRef.current
    speechRef.current = null
    await stopRecorder()
    if (session) {
      const transcript = await session.stop()
      const score = scoreRecitation(words, transcript, 'speech')
      setResult(score)
      if (score.mistakes === 0 && transcript) toast.success('All words verified — masha Allah!')
      else if (!transcript) toast.error('Nothing was heard — try again closer to the microphone')
    }
  }

  function scoreGuided() {
    const score = scoreRecitation(words, '', 'guided')
    // apply the learner's honest self-report on top of the empty transcript
    const marked: ReciteScore['words'] = score.words.map((w, i) => (guidedMissed.has(i) ? { ...w, verdict: 'skipped' as const } : { ...w, verdict: 'correct' as const }))
    const mistakes = marked.filter((w) => w.verdict === 'skipped').length
    setResult({ words: marked, score: marked.length ? (marked.length - mistakes) / marked.length : 1, mistakes, transcript: '', mode: 'guided' })
    setGuidedOpen(false)
    if (mistakes === 0) toast.success('All words accounted for — masha Allah!')
  }

  function reset() {
    setResult(null)
    setTakeUrl(null)
    setTakeBlob(null)
    setPartial('')
    setGuidedMissed(new Set())
    setGuidedOpen(false)
    setPhase('idle')
  }

  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
  const showWords = result?.words

  return (
    <div className="rounded-xl border bg-muted/30 p-3 space-y-3" data-testid="recite-check">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={onPlayReference}>▶ Play the reciter</Button>
        {phase === 'idle' && (
          <>
            <Button size="sm" onClick={record}>● Record (listen back)</Button>
            <Button size="sm" variant="outline" className="border-gold/50 text-gold-foreground" onClick={verify}>
              {supported ? '🎙 Verify recitation' : '🧮 Self-check words'}
            </Button>
          </>
        )}
        {(phase === 'recording' || phase === 'recording-verify') && (
          <Button size="sm" variant="destructive" onClick={phase === 'recording' ? stopRecorder : stopAndScore}>
            ■ Stop ({timer})
          </Button>
        )}
        {phase === 'done' && (
          <Button size="sm" variant="ghost" onClick={reset}>↺ Start over</Button>
        )}
        <span className="text-[11px] text-muted-foreground ml-auto">{label}</span>
      </div>

      {phase === 'recording' && <p className="text-xs text-destructive">Recording… recite now, then stop.</p>}
      {phase === 'recording-verify' && (
        <p className="text-xs text-destructive">
          Recording &amp; listening… recite from memory, then stop.
          {partial && <span className="block mt-1 text-muted-foreground">Heard so far: {partial}</span>}
        </p>
      )}

      {takeUrl && (
        <div className="flex items-center gap-2.5">
          <audio controls src={takeUrl} className="h-9 flex-1 min-w-0" />
          <span className="text-[10px] text-muted-foreground shrink-0">your take · stays on this device</span>
        </div>
      )}

      {guidedOpen && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Recite aloud from memory — then tap every word you stumbled on or forgot:</p>
          <div className="flex flex-wrap gap-1.5 justify-end" dir="rtl">
            {words.map((w, i) => (
              <button
                key={i}
                onClick={() => setGuidedMissed((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })}
                className={cn('rounded-lg border px-2 py-1 text-lg quran-text font-scheherazade', guidedMissed.has(i) ? 'border-destructive/60 bg-destructive/10' : 'hover:bg-muted/60')}
                aria-pressed={guidedMissed.has(i)}
              >
                {w}
              </button>
            ))}
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={scoreGuided}>🧮 Score my recitation</Button>
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-2 rounded-lg border bg-background/60 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={cn(result.mistakes === 0 ? 'border-primary/50 text-primary' : 'border-gold/50 text-gold-foreground')}>
              {Math.round(result.score * 100)}% words correct
            </Badge>
            <Badge variant="outline" className="text-[10px]">{result.mode === 'speech' ? 'verified by live speech check' : 'self-checked'}</Badge>
            {result.mistakes > 0 && <span className="text-[11px] text-muted-foreground">{result.mistakes} word{result.mistakes > 1 ? 's' : ''} to revisit — they will come back in review</span>}
          </div>
          {showWords && (
            <div className="flex flex-wrap gap-1.5 justify-end" dir="rtl">
              {showWords.map((w, i) => (
                <span
                  key={i}
                  title={w.verdict === 'skipped' ? 'Not heard / needs revision' : `Heard: ${w.heard ?? ''}`}
                  className={cn(
                    'rounded-lg border px-2 py-1 text-lg quran-text font-scheherazade',
                    w.verdict === 'correct' ? 'border-primary/50 bg-primary/10' : 'border-destructive/60 bg-destructive/10',
                  )}
                >
                  {w.word}
                </span>
              ))}
            </div>
          )}
          {result.transcript && <p className="text-[11px] text-muted-foreground">Heard: {result.transcript}</p>}
          <p className="text-[10px] text-muted-foreground">
            This check confirms word order and presence. Beauty of tajweed is refined with a teacher — recite it for someone qualified when you can.
          </p>
        </div>
      )}
    </div>
  )
}
