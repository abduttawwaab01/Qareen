// Shared cookie naming between Auth.js and the compatibility endpoints.
// Auth.js prefixes the session cookie with `__Secure-` when secure cookies are
// enabled; our custom login/register/reset endpoints must use the exact same
// name (it is also the JWT encryption salt).
export const USE_SECURE_COOKIES =
  process.env.QAREEN_FORCE_SECURE_COOKIE === "1" ||
  (process.env.AUTH_URL ?? "").startsWith("https://")

export const SESSION_COOKIE = `${USE_SECURE_COOKIES ? "__Secure-" : ""}authjs.session-token`
export const SESSION_TTL_DAYS = 30
