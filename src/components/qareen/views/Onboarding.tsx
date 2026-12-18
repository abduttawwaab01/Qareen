'use client'

// Qareen onboarding — preferences wizard; every choice is changeable later.
import { useState } from 'react'
import { useRouter } from '../router'
import { useSession } from '../store'
import { apiPost } from '../api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Toggle } from '@/components/ui/toggle'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

const FOCUS = [
  { key: 'reading', label: 'Reading', icon: '📖' },
  { key: 'memorization', label: 'Memorization', icon: '🧠' },
  { key: 'tajweed', label: 'Tajweed', icon: '🕌' },
  { key: 'understanding', label: 'Understanding', icon: '💡' },
]

export default function Onboarding() {
  const { navigate } = useRouter()
  const { user, prefs, savePrefs, refreshPrefs, reciters } = useSession()
  const [step, setStep] = useState(0)
  const [proficiency, setProficiency] = useState(prefs.arabicProficiency)
  const [focus, setFocus] = useState<string[]>(prefs.focusAreas)
  const [minutes, setMinutes] = useState(prefs.dailyMinutesGoal)
  const [ayatGoal, setAyatGoal] = useState(prefs.dailyAyatMemorizeGoal)
  const [reciter, setReciter] = useState(prefs.defaultReciter)
  const [showTranslation, setShowTranslation] = useState(prefs.showTranslation)
  const [showTransliteration, setShowTransliteration] = useState(prefs.showTransliteration)
  const [busy, setBusy] = useState(false)

  async function finish() {
    setBusy(true)
    try {
      await savePrefs({
        arabicProficiency: proficiency,
        focusAreas: focus.length ? focus : ['reading'],
        dailyMinutesGoal: minutes,
        dailyAyatMemorizeGoal: ayatGoal,
        defaultReciter: reciter,
        showTranslation,
        showTransliteration,
        onboardedAt: new Date().toISOString(),
      })
      toast.success('Your learning preferences are set')
      navigate('/dashboard')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save preferences')
    } finally {
      setBusy(false)
    }
  }

  const steps = ['Focus', 'Proficiency', 'Daily rhythm', 'Reciter & meaning']

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 pattern-band">
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <div className="text-sm text-gold tracking-widest mb-1">QAREEN · قرين</div>
          <h1 className="text-xl font-semibold">Let&apos;s shape your journey</h1>
          <p className="text-xs text-muted-foreground mt-1">Every preference can be changed later in Settings.</p>
        </div>
        <div className="flex gap-1.5 mb-5">
          {steps.map((s, i) => (
            <div key={s} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')} aria-label={`Step ${i + 1}: ${s}`} />
          ))}
        </div>
        <Card className="rounded-2xl">
          <CardContent className="p-6 space-y-5">
            {step === 0 && (
              <div>
                <Label className="text-sm font-medium">What would you like to focus on?</Label>
                <div className="flex flex-wrap gap-2 mt-3">
                  {FOCUS.map((f) => (
                    <Toggle
                      key={f.key}
                      pressed={focus.includes(f.key)}
                      onPressedChange={(on) => setFocus(on ? [...focus, f.key] : focus.filter((k) => k !== f.key))}
                      variant="outline"
                      aria-pressed={focus.includes(f.key)}
                      className="gap-1.5 rounded-full data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                    >
                      <span aria-hidden>{f.icon}</span> {f.label}
                    </Toggle>
                  ))}
                </div>
              </div>
            )}
            {step === 1 && (
              <div>
                <Label className="text-sm font-medium">How would you describe your Arabic reading?</Label>
                <div className="grid gap-2 mt-3">
                  {[
                    ['beginner', 'Beginner — learning the letters'],
                    ['intermediate', 'Intermediate — read fluently with diacritics'],
                    ['advanced', 'Advanced — comfortable with classical text'],
                    ['hafiz', 'Hafiz/Hafiza — memorized portions of the Qur\'an'],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setProficiency(key)}
                      className={cn('text-left text-sm rounded-xl border p-3 transition-colors', proficiency === key ? 'border-primary bg-accent' : 'border-border hover:bg-muted/50')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <Label className="text-sm font-medium">Daily learning time</Label>
                  <div className="flex items-center gap-3 mt-3">
                    <Slider value={[minutes]} min={5} max={120} step={5} onValueChange={(v) => setMinutes(v[0])} />
                    <span className="text-sm w-16 text-right">{minutes} min</span>
                  </div>
                </div>
                <div>
                  <Label className="text-sm font-medium">Daily memorization target</Label>
                  <div className="flex items-center gap-3 mt-3">
                    <Slider value={[ayatGoal]} min={1} max={20} step={1} onValueChange={(v) => setAyatGoal(v[0])} />
                    <span className="text-sm w-16 text-right">{ayatGoal} ayat</span>
                  </div>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <Label className="text-sm font-medium">Preferred reciter</Label>
                  <Select value={reciter} onValueChange={setReciter}>
                    <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                    <SelectContent className="max-h-64">
                      {reciters.map((r) => (
                        <SelectItem key={r.id} value={r.id}>{r.name} · {r.style}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">Show translation</div>
                    <div className="text-xs text-muted-foreground">Saheeh International (English)</div>
                  </div>
                  <Switch checked={showTranslation} onCheckedChange={setShowTranslation} />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">Show transliteration</div>
                    <div className="text-xs text-muted-foreground">A learning aid under the Arabic</div>
                  </div>
                  <Switch checked={showTransliteration} onCheckedChange={setShowTransliteration} />
                </div>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => (step === 0 ? navigate(user ? '/dashboard' : '/auth/signin') : setStep(step - 1))}>
                {step === 0 ? 'Skip for now' : 'Back'}
              </Button>
              {step < 3 ? (
                <Button onClick={() => setStep(step + 1)} disabled={step === 0 && !focus.length}>Continue</Button>
              ) : (
                <Button onClick={finish} disabled={busy}>{busy ? 'Saving…' : 'Begin'}</Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
