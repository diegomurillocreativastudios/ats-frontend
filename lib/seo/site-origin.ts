import { APP_NAME } from "@/lib/app-brand"
import type { Locale } from "@/i18n/routing"

/** Brand green from `app/globals.css` (`--color-green-primary`). */
export const APP_THEME_COLOR = "#6EB940"

/** Logo PNG used for social cards. Dimensions match `public/Applican_Tree.png`. */
export const DEFAULT_SOCIAL_IMAGE = {
  url: "/Applican_Tree.png",
  width: 696,
  height: 376,
  alt: APP_NAME,
} as const

const OPEN_GRAPH_LOCALE_BY_APP_LOCALE: Record<Locale, string> = {
  es: "es_ES",
  en: "en_US",
  de: "de_DE",
  fr: "fr_FR",
  it: "it_IT",
}

/** Open Graph locale tag for the active app locale. Unknown → `es_ES`. */
export function toOpenGraphLocale(locale: string | undefined | null): string {
  if (locale && locale in OPEN_GRAPH_LOCALE_BY_APP_LOCALE) {
    return OPEN_GRAPH_LOCALE_BY_APP_LOCALE[locale as Locale]
  }
  return OPEN_GRAPH_LOCALE_BY_APP_LOCALE.es
}

/**
 * Public site origin from `NEXT_PUBLIC_APP_URL`.
 * Returns undefined when the variable is missing or not a valid absolute URL.
 */
export function readMetadataBase(
  raw: string | undefined = process.env.NEXT_PUBLIC_APP_URL
): URL | undefined {
  const trimmed = raw?.trim().replace(/\/$/, "")
  if (!trimmed) return undefined
  try {
    const url = new URL(trimmed)
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined
    return url
  } catch {
    return undefined
  }
}

const DEV_METADATA_BASE = new URL("http://localhost:3000")

function readVercelOrigin(raw: string | undefined): URL | undefined {
  const trimmed = raw?.trim().replace(/\/$/, "")
  if (!trimmed) return undefined
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  return readMetadataBase(withProtocol)
}

/**
 * Origin for relative Open Graph and Twitter images.
 * Prefers `NEXT_PUBLIC_APP_URL`, then `VERCEL_URL`. Outside production, falls back to
 * localhost so Next.js does not warn and substitute the same origin itself.
 */
export function resolveMetadataBase(input?: {
  appUrl?: string
  vercelUrl?: string
  nodeEnv?: string
}): URL | undefined {
  const explicit = readMetadataBase(input?.appUrl ?? process.env.NEXT_PUBLIC_APP_URL)
  if (explicit) return explicit

  const vercel = readVercelOrigin(input?.vercelUrl ?? process.env.VERCEL_URL)
  if (vercel) return vercel

  const nodeEnv = input?.nodeEnv ?? process.env.NODE_ENV
  if (nodeEnv !== "production") return DEV_METADATA_BASE
  return undefined
}

/** Origin without a trailing slash, or null when the public URL is not configured. */
export function readPublicOrigin(
  raw: string | undefined = process.env.NEXT_PUBLIC_APP_URL
): string | null {
  const base = readMetadataBase(raw)
  if (!base) return null
  return base.href.replace(/\/$/, "")
}

export function readGoogleSiteVerification(
  raw: string | undefined = process.env.GOOGLE_SITE_VERIFICATION
): string | undefined {
  const trimmed = raw?.trim()
  return trimmed ? trimmed : undefined
}
