'use client'

// Qareen auth screens: sign-in / register / password reset (documented fallbacks).
import { useState } from 'react'
import { useRouter } from '../router'
import { apiPost, ApiError } from '../api'
import { useSession, type User, type Prefs } from '../store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toast } from 'sonner'
import { Link } from '../router'

type Mode = 'signin' | 'register' | 'reset'

export default function Auth({ mode }: { mode: Mode }) {
  const { navigate } = useRouter()
  const { setAuthed } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState('LEARNER')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'info' | 'success' | 'error'; text: string } | null>(null)
  const [devToken, setDevToken] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      if (mode === 'signin') {
        const data = await apiPost<{ user: User; prefs: Partial<Prefs> | null }>('/auth/login', { email, password })
        setAuthed(data.user, data.prefs ?? undefined)
        toast.success(`Welcome back${data.user.name ? `, ${data.user.name}` : ''}`)
        navigate('/dashboard')
      } else if (mode === 'register') {
        const data = await apiPost<{ user: User; verifyToken?: string; emailDelivery: string }>('/auth/register', { email, password, name, role })
        if (data.verifyToken) {
          // email delivery not configured in this environment — documented dev fallback
          setDevToken(data.verifyToken)
          setNotice({ kind: 'info', text: 'Email delivery is not configured here, so your verification token is shown below. Tap "Verify now" to confirm your address.' })
        } else {
          setNotice({ kind: 'info', text: 'Verification email sent (delivery configured).' })
        }
        const me = await apiPost<{ user: User; prefs: Partial<Prefs> | null }>('/auth/login', { email, password })
        setAuthed(me.user, me.prefs ?? undefined)
      } else {
        const data = await apiPost<{ sent: boolean; resetToken?: string }>('/auth/request-reset', { email })
        if (data.resetToken) {
          setDevToken(data.resetToken)
          setNotice({ kind: 'info', text: 'Email delivery is not configured here. Your one-hour reset token is shown below — set a new password now.' })
        } else {
          setNotice({ kind: 'success', text: 'If that account exists, reset instructions are on their way.' })
        }
      }
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof ApiError ? err.message : 'Something went wrong' })
    } finally {
      setBusy(false)
    }
  }

  async function verifyNow() {
    if (!devToken) return
    try {
      await apiPost('/auth/verify-email', { token: devToken })
      toast.success('Email verified')
      navigate('/onboarding')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Verification failed')
    }
  }

  async function doReset() {
    if (!devToken) return
    try {
      const data = await apiPost<{ user: User }>('/auth/reset', { token: devToken, password: newPassword })
      setAuthed(data.user)
      toast.success('Password updated — you are signed in')
      navigate('/dashboard')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Reset failed')
    }
  }

  const title = mode === 'signin' ? 'Sign in to Qareen' : mode === 'register' ? 'Create your account' : 'Recover your password'

  return (
    <div className="min-h-screen flex flex-col pattern-band">
      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="text-center mb-6">
            <Link to="/" className="text-2xl font-semibold text-primary">قرين Qareen</Link>
            <p className="text-sm text-muted-foreground mt-1">Your Companion in Qur&apos;an Learning</p>
          </div>
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">{title}</CardTitle>
              {mode === 'register' && (
                <CardDescription className="text-xs">
                  A free account saves bookmarks, progress, memorization plans, and quiz results across devices.
                </CardDescription>
              )}
            </CardHeader>
            <CardContent>
              <form onSubmit={submit} className="space-y-4">
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
                </div>
                {mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <Input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />
                  </div>
                )}
                {mode === 'reset' && devToken && (
                  <div className="space-y-1.5">
                    <Label htmlFor="newPassword">New password</Label>
                    <Input id="newPassword" type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
                    <Button type="button" className="w-full" onClick={doReset}>Set new password</Button>
                  </div>
                )}
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <Label>I am joining as</Label>
                    <Select value={role} onValueChange={setRole}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="LEARNER">Learner</SelectItem>
                        <SelectItem value="HIFZ_STUDENT">Hifz student</SelectItem>
                        <SelectItem value="TEACHER">Teacher</SelectItem>
                        <SelectItem value="PARENT">Parent</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {mode !== 'reset' && <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</Button>}
                {mode === 'reset' && !devToken && <Button type="submit" className="w-full" disabled={busy}>Send reset token</Button>}
              </form>

              {notice && (
                <Alert className="mt-4 border-gold/40">
                  <AlertDescription className="text-xs">{notice.text}</AlertDescription>
                </Alert>
              )}
              {devToken && (
                <div className="mt-3 rounded-lg border bg-muted/40 p-3">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Fallback token (SMTP not configured)</div>
                  <code className="text-[10px] break-all select-all">{devToken}</code>
                  {mode === 'register' && (
                    <Button size="sm" className="mt-2 w-full" onClick={verifyNow}>Verify now</Button>
                  )}
                </div>
              )}

              <div className="mt-5 text-xs text-muted-foreground space-y-1.5">
                {mode !== 'signin' && <div>Already have an account? <Link to="/auth/signin" className="text-primary font-medium">Sign in</Link></div>}
                {mode !== 'register' && <div>New here? <Link to="/auth/register" className="text-primary font-medium">Create an account</Link></div>}
                {mode !== 'reset' && <div><Link to="/auth/reset" className="text-primary font-medium">Forgot your password?</Link></div>}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
