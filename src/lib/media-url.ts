// Shared cache-busting URL for post/announcement media served by the
// authenticated media route. Keep every surface on the same URL shape.
export function postMediaUrl(postId: string, version?: string | null): string {
  const v = version ? `?v=${encodeURIComponent(version)}` : ''
  return `/api/community/posts/${postId}/media${v}`
}
