'use client'

import dynamic from 'next/dynamic'

// Qareen is a single-served-route SPA; the whole experience lives under this
// route with hash-based deep links (see docs/ROUTES.md).
const QareenApp = dynamic(() => import('@/components/qareen/QareenApp'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background">
      <div className="text-3xl font-semibold text-primary">قرين</div>
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  ),
})

export default function Page() {
  return <QareenApp />
}
