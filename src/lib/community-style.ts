// Shared, allow-listed text styling for Community posts (WhatsApp-status-like
// colours, backgrounds and fonts). Values are validated on the server and
// stored inside CommunityPost.metaJson.style — no schema change needed.
// This module is client-safe: it only exports plain data and pure helpers.

export const POST_TEXT_COLORS = [
  { key: "auto", label: "Auto", hex: null },
  { key: "white", label: "Snow", hex: "#ffffff" },
  { key: "cream", label: "Cream", hex: "#fef3c7" },
  { key: "ink", label: "Ink", hex: "#0f172a" },
  { key: "emerald", label: "Emerald", hex: "#047857" },
  { key: "teal", label: "Teal", hex: "#0f766e" },
  { key: "sky", label: "Sky", hex: "#0369a1" },
  { key: "gold", label: "Gold", hex: "#b45309" },
  { key: "rose", label: "Rose", hex: "#be123c" },
  { key: "violet", label: "Violet", hex: "#6d28d9" },
] as const

export type PostTextColorKey = (typeof POST_TEXT_COLORS)[number]["key"]
const TEXT_COLOR_KEYS = new Set<string>(POST_TEXT_COLORS.map((c) => c.key))

export const POST_BACKGROUNDS = [
  {
    key: "none",
    label: "Plain",
    css: "",
    dark: false,
    hint: "Keep the normal feed background",
  },
  {
    key: "emerald",
    label: "Emerald garden",
    css: "radial-gradient(circle at 18% 12%, rgba(255,255,255,.16) 0, transparent 38%), linear-gradient(135deg, #022c22 0%, #065f46 52%, #0f766e 100%)",
    dark: true,
    hint: "Deep emerald gradient",
  },
  {
    key: "midnight",
    label: "Midnight",
    css: "radial-gradient(circle at 85% 10%, rgba(129,140,248,.28) 0, transparent 42%), linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)",
    dark: true,
    hint: "Night sky with indigo glow",
  },
  {
    key: "sunset",
    label: "Sunset",
    css: "radial-gradient(circle at 80% 15%, rgba(253,186,116,.3) 0, transparent 40%), linear-gradient(135deg, #7c2d12 0%, #be123c 55%, #c2410c 100%)",
    dark: true,
    hint: "Warm sunset gradient",
  },
  {
    key: "royal",
    label: "Royal violet",
    css: "radial-gradient(circle at 20% 85%, rgba(96,165,250,.28) 0, transparent 42%), linear-gradient(135deg, #3b0764 0%, #6d28d9 55%, #1d4ed8 100%)",
    dark: true,
    hint: "Violet to royal blue",
  },
  {
    key: "ocean",
    label: "Ocean",
    css: "radial-gradient(circle at 80% 20%, rgba(255,255,255,.14) 0, transparent 36%), linear-gradient(135deg, #0c4a6e 0%, #0369a1 55%, #0891b2 100%)",
    dark: true,
    hint: "Cool sea-blue gradient",
  },
  {
    key: "rose",
    label: "Rose",
    css: "radial-gradient(circle at 18% 80%, rgba(253,164,175,.24) 0, transparent 40%), linear-gradient(135deg, #831843 0%, #be185d 55%, #e11d48 100%)",
    dark: true,
    hint: "Rich rose gradient",
  },
  {
    key: "gold",
    label: "Golden hour",
    css: "radial-gradient(circle at 80% 10%, rgba(254,240,138,.25) 0, transparent 38%), linear-gradient(135deg, #78350f 0%, #b45309 55%, #d97706 100%)",
    dark: true,
    hint: "Warm amber gold",
  },
  {
    key: "sand",
    label: "Warm sand",
    css: "linear-gradient(135deg, #fef3c7 0%, #fde68a 55%, #fcd34d 100%)",
    dark: false,
    hint: "Soft light-gold paper",
  },
  {
    key: "mist",
    label: "Morning mist",
    css: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 55%, #cbd5e1 100%)",
    dark: false,
    hint: "Clean light-grey gradient",
  },
] as const

export type PostBackgroundKey = (typeof POST_BACKGROUNDS)[number]["key"]
const BACKGROUND_KEYS = new Set<string>(POST_BACKGROUNDS.map((b) => b.key))

export const POST_FONTS = [
  {
    key: "sans",
    label: "Modern",
    family: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
  },
  {
    key: "serif",
    label: "Classic",
    family: 'Georgia, "Palatino Linotype", "Book Antiqua", serif',
  },
  {
    key: "amiri",
    label: "Amiri",
    family: '"Amiri", "Scheherazade New", serif',
  },
  {
    key: "scheherazade",
    label: "Scheherazade",
    family: '"Scheherazade New", "Amiri", serif',
  },
  {
    key: "mono",
    label: "Mono",
    family: "var(--font-geist-mono), ui-monospace, monospace",
  },
] as const

export type PostFontKey = (typeof POST_FONTS)[number]["key"]
const FONT_KEYS = new Set<string>(POST_FONTS.map((f) => f.key))

export type PostStyle = {
  textColor: PostTextColorKey
  background: PostBackgroundKey
  font: PostFontKey
  align: "left" | "center"
}

export const DEFAULT_POST_STYLE: PostStyle = {
  textColor: "auto",
  background: "none",
  font: "sans",
  align: "left",
}

export function isPostTextColorKey(value: unknown): value is PostTextColorKey {
  return typeof value === "string" && TEXT_COLOR_KEYS.has(value)
}
export function isPostBackgroundKey(value: unknown): value is PostBackgroundKey {
  return typeof value === "string" && BACKGROUND_KEYS.has(value)
}
export function isPostFontKey(value: unknown): value is PostFontKey {
  return typeof value === "string" && FONT_KEYS.has(value)
}

/** Normalise arbitrary input to a safe style object (unknown fields are dropped). */
export function normalizePostStyle(raw: unknown): PostStyle {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_POST_STYLE }
  const r = raw as Record<string, unknown>
  return {
    textColor: isPostTextColorKey(r.textColor) ? r.textColor : "auto",
    background: isPostBackgroundKey(r.background) ? r.background : "none",
    font: isPostFontKey(r.font) ? r.font : "sans",
    align: r.align === "center" ? "center" : "left",
  }
}

export function isDefaultPostStyle(style: PostStyle): boolean {
  return (
    style.textColor === DEFAULT_POST_STYLE.textColor &&
    style.background === DEFAULT_POST_STYLE.background &&
    style.font === DEFAULT_POST_STYLE.font &&
    style.align === DEFAULT_POST_STYLE.align
  )
}

/** Server-side sanitizer: returns a valid style or null when absent/default. */
export function sanitizePostStyle(raw: unknown): PostStyle | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const style = normalizePostStyle(raw)
  return isDefaultPostStyle(style) ? null : style
}

export function postStylePresentation(style: PostStyle) {
  const background = POST_BACKGROUNDS.find((b) => b.key === style.background) ?? POST_BACKGROUNDS[0]
  const textColor = POST_TEXT_COLORS.find((c) => c.key === style.textColor) ?? POST_TEXT_COLORS[0]
  const font = POST_FONTS.find((f) => f.key === style.font) ?? POST_FONTS[0]
  const color =
    textColor.hex ??
    (background.key === "none" ? undefined : background.dark ? "#ffffff" : "#0f172a")
  return { background, textColor, font, color }
}
