'use client'

// Qareen landing — guest entry point. Calm, respectful, content-first.
import { Link, useRouter } from '../router'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useSession } from '../store'
import { useEffect } from 'react'
import { BismillahHeader } from '../ui'
import { ADMIN_PHONE_DISPLAY, adminWhatsAppUrl } from '@/lib/contact'
import { DonationCard, donationWhatsAppUrl } from '../DonationNudge'

const FEATURES = [
  { icon: '📖', title: 'Read', desc: 'All 114 surahs in verified Uthmani script with translations, transliteration, and tafsir.', to: '/quran' },
  { icon: '🎧', title: 'Listen', desc: 'Stream recordings from 34 renowned reciters, ayah by ayah or in continuous flow.', to: '/audio' },
  { icon: '🧠', title: 'Memorize', desc: 'Qareen Hifz builds a personal revision plan with spaced repetition that respects your pace.', to: '/hifz' },
  { icon: '🕌', title: 'Learn Tajweed', desc: 'A ten-module academy with verified Qur\'anic examples and gentle assessments.', to: '/tajweed' },
  { icon: '✍️', title: 'Practice', desc: 'Interactive quizzes generated only from the verified Qur\'anic text.', to: '/quiz' },
  { icon: '📈', title: 'Grow', desc: 'Track reading, memorization, revision, and Tajweed progress with encouraging analytics.', to: '/progress' },
]

export default function Landing() {
  const { user, ready } = useSession()
  const { navigate } = useRouter()

  useEffect(() => {
    if (ready && user && user.role !== 'GUEST') navigate('/dashboard')
  }, [ready, user])

  return (
    <div className="min-h-screen flex flex-col">
      {/* hero */}
      <section className="qareen-hero qareen-holo pattern-band text-white qareen-fade-up">
        <div className="max-w-3xl mx-auto px-6 pt-16 pb-14 text-center">
          <div className="text-gold/90 text-sm tracking-[0.3em] mb-4">قرين · QAREEN</div>
          <h1 className="text-3xl sm:text-4xl font-semibold leading-tight">Your Companion in Qur&apos;an Learning</h1>
          <div className="my-6 text-gold/70">﴾ ﴿</div>
          <div className="max-w-xl mx-auto">
            <BismillahHeader />
          </div>
          <p className="text-white/85 text-sm sm:text-base max-w-xl mx-auto">
            Read, listen, memorize, and understand the Holy Qur&apos;an — with verified Uthmani text,
            beloved reciters, and a memorization engine that remembers with you.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <Button size="lg" className="qareen-gold-button bg-[var(--gold-solid)] text-white hover:bg-[var(--gold-solid)]" onClick={() => navigate('/quran')}>
              Explore the Qur&apos;an
            </Button>
            <Button size="lg" variant="outline" className="bg-transparent border-white/40 text-white hover:bg-white/10 hover:text-white" onClick={() => navigate('/auth/signin')}>
              Sign in
            </Button>
          </div>
          <p className="mt-4 text-xs text-white/70">No account needed to read, listen, and try lessons.</p>
        </div>
      </section>

      {/* features */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {FEATURES.map((f) => (
          <Link key={f.title} to={f.to}>
            <Card className="h-full rounded-2xl shadow-sm hover:shadow-md transition-shadow border-border/70">
              <CardContent className="p-5">
                <div className="text-2xl mb-2" aria-hidden>{f.icon}</div>
                <div className="font-medium text-primary">{f.title}</div>
                <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{f.desc}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      {/* trust strip */}
      <section className="max-w-5xl mx-auto px-6 pb-8">
        <Card className="rounded-2xl">
          <CardContent className="p-6 grid gap-4 sm:grid-cols-3 text-sm">
            <div>
              <div className="font-medium text-primary mb-1">Verified text only</div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Qur&apos;anic text comes from Tanzil.net (Uthmani Hafs) via AlQuran.cloud, frozen after
                integrity checks. It is never rewritten or AI-generated.
              </p>
            </div>
            <div>
              <div className="font-medium text-primary mb-1">Authorized audio</div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Recitations stream from everyayah.com with per-reciter attribution and verified coverage.
              </p>
            </div>
            <div>
              <div className="font-medium text-primary mb-1">Honest by design</div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                No ads during learning. No fake claims — features that need review or external services say so openly.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="max-w-3xl mx-auto px-6 pb-16 space-y-3">
        <h2 className="text-lg font-semibold text-primary text-center">Support Qareen 💚</h2>
        <p className="text-xs text-muted-foreground text-center max-w-xl mx-auto">Qareen is free for every learner. If you can, support the work through the official Skoolar Technologies account below.</p>
        <DonationCard />
      </section>

      <footer className="mt-auto border-t py-6 text-center text-xs text-muted-foreground">
        <p>Qur&apos;an text: Tanzil.net (Uthmani Hafs) via AlQuran.cloud · Audio: everyayah.com · Tafsir: Ibn Kathir (EN) via AlQuran.cloud</p>
        <p className="mt-1">Qareen — Your Companion in Qur&apos;an Learning</p>
        <p className="mt-2">
          Support &amp; contact:{' '}
          <a className="text-primary underline underline-offset-2" href={adminWhatsAppUrl()} target="_blank" rel="noreferrer">WhatsApp {ADMIN_PHONE_DISPLAY}</a>
        </p>
        <p className="mt-1">
          💚 Support Qareen — keep it free for everyone:{' '}
          <a className="text-primary underline underline-offset-2" href={donationWhatsAppUrl()} target="_blank" rel="noreferrer">Donate via WhatsApp</a>
        </p>
      </footer>
    </div>
  )
}
