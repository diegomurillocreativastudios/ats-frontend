/**
 * Locales de interfaz soportados por el frontend.
 *
 * `next-intl` se configura SIN ruteo por prefijo de URL (`/en`, ...) para no
 * refactorizar las rutas existentes hacia `app/[locale]/`. El locale activo
 * es el idioma de ambiente: `i18n/request.ts` lo resuelve con
 * `resolvePlatformLocale()` contra `GET /api/platform/locale`. Cookie
 * `NEXT_LOCALE` y `Accept-Language` no eligen el idioma. `es` es el
 * default/fallback.
 */

export const locales = ["es", "en", "de", "fr", "it"] as const

export type Locale = (typeof locales)[number]

export const defaultLocale: Locale = "es"

export const localeCookieName = "NEXT_LOCALE"

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value)
}
