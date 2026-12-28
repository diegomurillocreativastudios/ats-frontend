import { defaultLocale, isLocale, type Locale } from "@/i18n/routing"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"

export interface ResolvePlatformLocaleOptions {
  backendBaseUrl?: string
}

interface PlatformLocaleResponse {
  locale?: unknown
  enabledLocales?: unknown
  isConfigured?: unknown
}

const FETCH_TIMEOUT_MS = 3000
const CACHE_TTL_MS = 60_000

let cachedLocale: Locale | null = null
let cacheExpiresAt = 0
let lastKnownLocale: Locale | null = null

function isEnabled(locale: Locale, enabledLocales: unknown): boolean {
  if (!Array.isArray(enabledLocales) || enabledLocales.length === 0) {
    return true
  }

  return enabledLocales.some(
    (value) => typeof value === "string" && value.toLowerCase() === locale,
  )
}

function fallbackLocale(): Locale {
  return lastKnownLocale ?? defaultLocale
}

/** Clears the in-memory locale cache. Tests may keep the last known locale. */
export function resetPlatformLocaleCache(options?: { keepLastKnown?: boolean }): void {
  cachedLocale = null
  cacheExpiresAt = 0
  if (!options?.keepLastKnown) {
    lastKnownLocale = null
  }
}

/**
 * Locale de ambiente. Ignora cookie y Accept-Language.
 * Cachea 60 s solo cuando el idioma ya está configurado.
 * Si el backend falla, usa el último idioma conocido; si no hay, `es`.
 */
export async function resolvePlatformLocale(
  options: ResolvePlatformLocaleOptions = {},
): Promise<Locale> {
  const now = Date.now()
  if (cachedLocale && now < cacheExpiresAt) {
    return cachedLocale
  }

  const backendBaseUrl = (
    options.backendBaseUrl ?? getServerBackendBaseUrl()
  ).replace(/\/$/, "")

  if (!backendBaseUrl) {
    return fallbackLocale()
  }

  try {
    const response = await fetch(`${backendBaseUrl}/api/platform/locale`, {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!response.ok) {
      return fallbackLocale()
    }

    const body = (await response.json()) as PlatformLocaleResponse
    if (!isLocale(body.locale) || !isEnabled(body.locale, body.enabledLocales)) {
      return fallbackLocale()
    }

    lastKnownLocale = body.locale
    if (body.isConfigured === true) {
      cachedLocale = body.locale
      cacheExpiresAt = now + CACHE_TTL_MS
    } else {
      cachedLocale = null
      cacheExpiresAt = 0
    }

    return body.locale
  } catch {
    return fallbackLocale()
  }
}
