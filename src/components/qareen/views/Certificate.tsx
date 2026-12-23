'use client'

// Learner certificate — branded by the super admin (CEO name, signature, footer note).
import { useSession } from '../store'
import { useApiData } from '../api'
import { EmptyState, Spinner } from '../ui'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useRouter } from '../router'

type CertData = {
  certificate: { enabled: boolean; orgName: string; ceoName: string; ceoTitle: string; signerName: string; signerTitle: string; signatureUrl: string; footerNote: string }
  learner: { name: string; email: string; joinedAt: string }
  stats: { ayatRead: number; ayatMemorized: number; stablePassages: number }
}

export default function Certificate() {
  const { user } = useSession()
  const { navigate } = useRouter()
  const data = useApiData<CertData>(user ? '/certificate' : null)

  if (!user) return <EmptyState icon="🏅" title="Sign in to view your certificate" />
  if (data.loading || !data.data) return data.error ? <div className="p-6 text-destructive text-sm">{data.error}</div> : <Spinner />
  const { certificate: cert, learner, stats } = data.data

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto pb-32 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">🏅 Your certificate</h1>
          <p className="text-xs text-muted-foreground mt-1">Issued under Qareen&apos;s official certification, signed by the leadership.</p>
        </div>
        <Button variant="outline" onClick={() => window.print()}>🖨 Print / save PDF</Button>
      </div>

      <Card className="rounded-2xl overflow-hidden border-gold/40">
        <CardContent className="p-0">
          <div className="rounded-2xl border-4 border-double border-gold/50 bg-[radial-gradient(circle_at_top,_rgba(245,230,172,0.28),_transparent_55%),linear-gradient(180deg,_#fffdf7,_#f8f3e6)] p-6 sm:p-10 text-center space-y-4">
            <div className="text-xs tracking-[0.3em] text-gold-foreground uppercase">{cert.orgName || 'Qareen'}</div>
            <div className="text-5xl">🏅</div>
            <div className="font-display text-3xl sm:text-4xl text-primary">Certificate of Completion</div>
            <div className="text-sm text-muted-foreground">This certificate is proudly presented to</div>
            <div className="font-display text-2xl sm:text-3xl break-words">{learner.name}</div>
            <div className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">{cert.footerNote || "Awarded for sincere dedication to the Qur'an."}</div>
            <div className="flex flex-wrap justify-center gap-4 text-xs text-muted-foreground pt-2">
              <span>📖 {stats.ayatRead} ayat read</span>
              <span>🌿 {stats.ayatMemorized} ayat in Hifz</span>
              <span>🌳 {stats.stablePassages} stable</span>
            </div>
            <div className="flex flex-wrap items-end justify-center gap-10 pt-8">
              <div className="min-w-[160px] text-center">
                {cert.signatureUrl ? (
                  <img src={cert.signatureUrl} alt="Official signature" className="h-16 object-contain mx-auto" />
                ) : (
                  <div className="h-16" />
                )}
                <div className="border-t border-gold/50 mt-1 pt-1 text-sm font-medium">{cert.ceoName || 'Leadership'}</div>
                <div className="text-[11px] text-muted-foreground">{cert.ceoTitle || 'CEO'}</div>
              </div>
              {(cert.signerName || cert.signerTitle) && (
                <div className="min-w-[160px] text-center">
                  <div className="h-16" />
                  <div className="border-t border-gold/50 mt-1 pt-1 text-sm font-medium">{cert.signerName || 'Signer'}</div>
                  <div className="text-[11px] text-muted-foreground">{cert.signerTitle || 'Director'}</div>
                </div>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground pt-2">Awarded {new Date().toLocaleDateString()} · {cert.orgName || 'Qareen'}</div>
          </div>
        </CardContent>
      </Card>
      <div className="text-center">
        <Button variant="ghost" onClick={() => navigate('/settings')}>Back to settings</Button>
      </div>
    </div>
  )
}
