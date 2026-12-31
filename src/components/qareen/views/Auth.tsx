'use client'

// Qareen auth screens: sign-in / register / password reset (documented fallbacks).
import { useState } from 'react'
import { useRouter } from '../router'
import { apiPost, ApiError } from '../api'
import { useSession, type User, type Prefs } from '../store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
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
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'info' | 'success' | 'error'; text: string } | null>(null)
  const [devToken, setDevToken] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [accountType, setAccountType] = useState<'learner' | 'teacher'>('learner')
  const [teacherBio, setTeacherBio] = useState('')
  const [teacherCredentials, setTeacherCredentials] = useState('')
  const [teacherCvUrl, setTeacherCvUrl] = useState('')
  const [teacherCertificateUrl, setTeacherCertificateUrl] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setNotice(null)
    try {
      if (mode === 'signin') {
        const data = await apiPost<{ user: User; prefs: Partial<Prefs> | null }>('/auth/login', { email, password })
        setAuthed(data.user, data.prefs ?? undefined)
        toast.success(`Welcome back${data.user.name ? `, ${data.user.name}` : ''}`)
        navigate(data.user.role === 'ADMIN' || data.user.isSuperAdmin ? '/admin/control' : '/dashboard')
      } else if (mode === 'register') {
        const data = await apiPost<{ user: User; teacherApplication?: string | null }>('/auth/register', {
          email, password, name, accountType,
          teacherBio, teacherCredentials, teacherCvUrl, teacherCertificateUrl,
        })
        if (data.teacherApplication === 'pending') {
          toast.success('Teacher application submitted — an admin will review it')
        } else {
          toast.success('Account created. Welcome to Qareen.')
        }
        const me = await apiPost<{ user: User; prefs: Partial<Prefs> | null }>('/auth/login', { email, password })
        setAuthed(me.user, me.prefs ?? undefined)
        navigate('/onboarding')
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
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="name">Name</Label>
                      <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Account type</Label>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setAccountType('learner')} className={`rounded-xl border px-3 py-2 text-sm ${accountType === 'learner' ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted/40'}`}>Learner</button>
                        <button type="button" onClick={() => setAccountType('teacher')} className={`rounded-xl border px-3 py-2 text-sm ${accountType === 'teacher' ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted/40'}`}>Teacher (approval required)</button>
                      </div>
                    </div>
                  </>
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
                {mode === 'register' && accountType === 'teacher' && (
                  <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                    <p className="text-xs text-muted-foreground">Teacher accounts are reviewed by the admin before teaching tools are enabled.</p>
                    <div className="space-y-1.5">
                      <Label htmlFor="teacherCredentials">Credentials / experience (required)</Label>
                      <Textarea id="teacherCredentials" value={teacherCredentials} onChange={(e) => setTeacherCredentials(e.target.value)} placeholder="Ijazah, teaching experience, qualifications..." rows={3} required />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="teacherCvUrl">CV / profile link (required)</Label>
                      <Input id="teacherCvUrl" value={teacherCvUrl} onChange={(e) => setTeacherCvUrl(e.target.value)} placeholder="https://..." required />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="teacherCert">Certificate link (optional)</Label>
                      <Input id="teacherCert" value={teacherCertificateUrl} onChange={(e) => setTeacherCertificateUrl(e.target.value)} placeholder="https://..." />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="teacherBio">Short bio (optional)</Label>
                      <Textarea id="teacherBio" value={teacherBio} onChange={(e) => setTeacherBio(e.target.value)} placeholder="What do you teach?" rows={2} />
                    </div>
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
                  <p className="text-xs text-muted-foreground rounded-lg border bg-muted/30 p-3">
                    You&apos;ll start as a <span className="font-medium text-foreground">Learner</span>. Teacher access is enabled only after admin approval.
                  </p>
                )}
                {mode !== 'reset' && <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : accountType === 'teacher' ? 'Create account & submit for approval' : 'Create account'}</Button>}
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
