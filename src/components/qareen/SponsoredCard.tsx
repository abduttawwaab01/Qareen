'use client'

// Gentle, admin-managed sponsored placements. Clearly labelled and never shown
// on core Qur'an/Hifz reading screens. Media may be any image or video link.
import { useEffect } from 'react'
import { useApiData } from './api'
import { subscribeAppEvent } from '@/lib/app-events'
import { resolveAdMedia } from '@/lib/ad-media'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export type Ad = {
  id: string
  title: string
  sponsorName: string | null
  body: string | null
  imageUrl: string | null
  mediaUrl?: string | null
  mediaType?: string | null
  targetUrl: string | null
  placement: string
}

export function SponsoredCard({ placement = 'FEED', className = '' }: { placement?: 'FEED' | 'DASHBOARD' | 'LEADERBOARD'; className?: string }) {
  const ads = useApiData<{ ads: Ad[] }>(`/ads?placement=${placement}`)
  const { refetch } = ads
  useEffect(() => subscribeAppEvent('ads', refetch), [refetch])
  const ad = ads.data?.ads[0]
  if (!ad) return null
  const media = resolveAdMedia({ mediaUrl: ad.mediaUrl, imageUrl: ad.imageUrl, mediaType: ad.mediaType })
  const copy = (
    <>
      <div className="mt-1 text-sm font-medium leading-snug">{ad.title}</div>
      {ad.body && <div className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{ad.body}</div>}
    </>
  )
  return (
    <Card className={`rounded-2xl border-dashed bg-muted/25 ${className}`}>
      <CardContent className="p-3.5">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-[9px] px-1.5 uppercase tracking-wider text-muted-foreground">Sponsored</Badge>
          {ad.sponsorName && <span className="text-[10px] text-muted-foreground">by {ad.sponsorName}</span>}
        </div>
        {ad.targetUrl ? (
          <a href={ad.targetUrl} target="_blank" rel="noopener noreferrer sponsored nofollow" className="block hover:underline">
            {copy}
          </a>
        ) : copy}
        {media.url && (
          media.kind === 'video' ? (
            <video src={media.url} controls muted playsInline preload="metadata" className="mt-2 max-h-48 w-full rounded-lg bg-black object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={media.url} alt="" className="mt-2 max-h-32 w-full rounded-lg object-cover" loading="lazy" />
          )
        )}
        {ad.targetUrl && (
          <a
            href={ad.targetUrl}
            target="_blank"
            rel="noopener noreferrer sponsored nofollow"
            className="mt-1.5 inline-block text-[11px] font-medium text-primary hover:underline"
          >
            Learn more ↗
          </a>
        )}
      </CardContent>
    </Card>
  )
}
