'use client'

// Feedback & improvements — a direct channel from members (and guests) to the
// admin: ideas, improvements, bug reports, praise and questions, with a
// transparent status for each submission ("my submissions" for signed-in users).
import { useState } from 'react'
import { apiPost, useApiData } from '../api'
import { useSession } from '../store'
import { Spinner } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { ADMIN_NAME, ADMIN_PHONE_DISPLAY, adminWhatsAppUrl } from '@/lib/contact'

type FeedbackKind = 'idea' | 'improvement' | 'bug' | 'praise' | 'question' | 'other'
type FeedbackTopic = 'reader' | 'tajweed' | 'community' | 'audio' | 'hifz' | 'quiz' | 'classes' | 'account' | 'general'

type FeedbackRow = {
  id: string
  kind: string
  topic: string
  message: string
  status: string
  adminNote: string | null
  createdAt: string
}

const KIND_LABEL: Record<string, string> = {
  idea: '💡 Idea',
  improvement: '⚙️ Improvement',
  bug: '🐞 Bug report',
  praise: '💛 Praise',
  question: '❓ Question',
  other: '✉️ Other',
}

const STATUS_STYLE: Record<string, string> = {
  OPEN: 'bg-muted text-muted-foreground',
  IN_REVIEW: 'bg-accent text-accent-foreground',
  PLANNED: 'bg-gold/15 text-gold-foreground border-gold/40',
  DONE: 'bg-primary/10 text-primary border-primary/40',
  DECLINED: 'bg-destructive/10 text-destructive border-destructive/40',
}

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Received',
  IN_REVIEW: 'Under review',
  PLANNED: 'Planned for a release',
  DONE: 'Shipped',
  DECLINED: 'Not planned for now',
}

export default function Feedback() {
  const { user } = useSession()
  const [kind, setKind] = useState<FeedbackKind>('idea')
  const [topic, setTopic] = useState<FeedbackTopic>('general')
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = useApiData<{ feedback: FeedbackRow[] }>(user ? '/feedback?mine=1' : null)

  async function submit() {
    if (message.trim().length < 8) {
      toast.error('Please write at least a short sentence so the admin can act on it.')
      return
    }
    setBusy(true)
    try {
      await apiPost('/feedback', {
        kind,
        topic,
        message: message.trim(),
        name: user ? undefined : name.trim() || undefined,
        email: email.trim() || undefined,
        page: typeof window !== 'undefined' ? window.location.hash.slice(1) || '/' : undefined,
      })
      toast.success('Sent to the admin — thank you!', {
        description: user
          ? 'You can follow its status below. Replies go to your account email.'
          : email.trim()
            ? 'If a reply is needed, it will go to the email you left.'
            : 'Sign in next time to follow the status of your suggestions.',
        duration: 7000,
      })
      setMessage('')
      mine.refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not send right now')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto pb-32 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Feedback &amp; improvements</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Everything you send here goes straight to the admin, {ADMIN_NAME}. Ideas, corrections to how things work,
          bug reports — all of it is read.
        </p>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="p-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">What is it about?</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as FeedbackKind)}>
                <SelectTrigger className="mt-1.5 h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(KIND_LABEL).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Which part of the app?</Label>
              <Select value={topic} onValueChange={(v) => setTopic(v as FeedbackTopic)}>
                <SelectTrigger className="mt-1.5 h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="reader">Reader &amp; Qur&apos;an text</SelectItem>
                  <SelectItem value="tajweed">Tajweed</SelectItem>
                  <SelectItem value="community">Community</SelectItem>
                  <SelectItem value="audio">Audio &amp; reciters</SelectItem>
                  <SelectItem value="hifz">Hifz &amp; memorisation</SelectItem>
                  <SelectItem value="quiz">Quiz</SelectItem>
                  <SelectItem value="classes">Classes &amp; teaching</SelectItem>
                  <SelectItem value="account">Account &amp; settings</SelectItem>
                  <SelectItem value="general">Something else</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-xs">Your message</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 2000))}
              rows={5}
              className="mt-1.5"
              placeholder="Describe it like you would to a friend: what you expected, what happened instead, what you wish Qareen could do…"
              aria-label="Feedback message"
            />
            <div className="text-right text-[10px] text-muted-foreground mt-1">{2000 - message.length} characters left</div>
          </div>

          {!user && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Your name (optional)</Label>
                <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} className="mt-1.5" aria-label="Your name" />
              </div>
              <div>
                <Label className="text-xs">Email for a reply (optional)</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value.slice(0, 120))} className="mt-1.5" aria-label="Email for a reply" />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[10px] text-muted-foreground max-w-sm">
              {user
                ? 'Submissions are linked to your account, so the admin can follow up with you directly.'
                : 'You can write as a guest. Only leave an email if you would like a reply.'}
            </p>
            <Button onClick={submit} disabled={busy || message.trim().length < 8}>
              {busy ? 'Sending…' : 'Send to the admin'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {user && (
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <div className="text-sm font-medium mb-2">My submissions</div>
            {mine.loading && !mine.data ? (
              <Spinner />
            ) : mine.error ? (
              <p className="text-xs text-destructive">{mine.error}</p>
            ) : !(mine.data?.feedback.length) ? (
              <p className="text-xs text-muted-foreground">Nothing yet — your first suggestion will appear here with its status.</p>
            ) : (
              <div className="space-y-2">
                {mine.data.feedback.map((f) => (
                  <div key={f.id} className="rounded-xl border px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span>{KIND_LABEL[f.kind] ?? f.kind}</span>
                      <Badge variant="outline" className="text-[10px] capitalize">{f.topic}</Badge>
                      <span className={`text-[10px] rounded-full border px-2 py-0.5 ${STATUS_STYLE[f.status] ?? ''}`}>
                        {STATUS_LABEL[f.status] ?? f.status}
                      </span>
                      <span className="text-[10px] text-muted-foreground ml-auto">{new Date(f.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-xs mt-1.5 leading-relaxed text-muted-foreground whitespace-pre-wrap">{f.message}</p>
                    {f.adminNote && (
                      <p className="text-[11px] mt-1.5 rounded-lg bg-accent/50 px-2.5 py-1.5">
                        <span className="font-medium">Admin note: </span>{f.adminNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <p className="text-[11px] text-muted-foreground">
        Something urgent or private? You can also reach the admin on WhatsApp{' '}
        <a className="text-primary underline underline-offset-2" href={adminWhatsAppUrl('feedback about Qareen')} target="_blank" rel="noreferrer">
          {ADMIN_PHONE_DISPLAY}
        </a>{' '}
        — but everything sent here is tracked, so nothing gets lost.
      </p>
    </div>
  )
}
