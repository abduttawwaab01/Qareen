'use client'

// Handoff bridge: the Recitation studio can pass a just-recorded take to the
// Community composer ("Share to community"). Module-level singleton — lives
// only for the current tab session, never persisted.
export type PendingRecitation = { blob: Blob; kind: 'audio' | 'video'; mimeType: string }

let pending: PendingRecitation | null = null

export function setPendingRecitation(r: PendingRecitation | null): void {
  pending = r
}

export function takePendingRecitation(): PendingRecitation | null {
  const p = pending
  pending = null
  return p
}

// Verse handoff: the Reader can attach a Qur'anic verse (with translation) to
// a community post so the composer pre-fills it — same session-only bridge.
export type PendingVerse = {
  surahId: number
  surahName: string
  ayahNumber: number
  arabic: string
  translation?: string
}

let pendingVerse: PendingVerse | null = null

export function setPendingVerse(v: PendingVerse | null): void {
  pendingVerse = v
}

export function takePendingVerse(): PendingVerse | null {
  const v = pendingVerse
  pendingVerse = null
  return v
}

// Designed ayah image handoff: the Reader can send a rendered ayah card to the
// Community composer so it can be posted directly (or downloaded for socials).
export type PendingImage = { blob: Blob; caption: string }

let pendingImage: PendingImage | null = null

export function setPendingImage(v: PendingImage | null): void {
  pendingImage = v
}

export function takePendingImage(): PendingImage | null {
  const v = pendingImage
  pendingImage = null
  return v
}
