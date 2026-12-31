'use client'

// Gentle, admin-managed sponsored placements. Clearly labelled and never shown
// on core Qur'an/Hifz reading screens.
import { useEffect } from 'react'
import { useApiData } from './api'
import { subscribeAppEvent } from '@/lib/app-events'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export type Ad = {
  id: string
  title: string
  sponsorName: string | null
  body: string | null
  imageUrl: string | null
  targetUrl: string | null
  placement: string
}

export function SponsoredCard({ placement = 'FEED', className = '' }: { placement?: 'FEED' | 'DASHBOARD' | 'LEADERBOARD'; className?: string }) {
  const ads = useApiData<{ ads: Ad[] }>(`/ads?placement=${placement}`)
  const { refetch } = ads
  useEffect(() => subscribeAppEvent('ads', refetch), [refetch])
  const ad = ads.data?.ads[0]
  if (!ad) return null
  const inner = (
    <>
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="text-[9px] px-1.5 uppercase tracking-wider text-muted-foreground">Sponsored</Badge>
        {ad.sponsorName && <span className="text-[10px] text-muted-foreground">by {ad.sponsorName}</span>}
      </div>
      <div className="mt-1 text-sm font-medium leading-snug">{ad.title}</div>
      {ad.body && <div className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{ad.body}</div>}
      {ad.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ad.imageUrl} alt="" className="mt-2 max-h-24 w-full rounded-lg object-cover" loading="lazy" />
      )}
    </>
  )
  return (
    <Card className={`rounded-2xl border-dashed bg-muted/25 ${className}`}>
      <CardContent className="p-3.5">
        {ad.targetUrl ? (
          <a href={ad.targetUrl} target="_blank" rel="noopener noreferrer sponsored nofollow" className="block hover:underline">
            {inner}
          </a>
        ) : inner}
      </CardContent>
    </Card>
  )
}
