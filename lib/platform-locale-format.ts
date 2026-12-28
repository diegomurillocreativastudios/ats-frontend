export type PlatformLocale = "es" | "en" | "de" | "fr" | "it"

export type LocaleCopy<T = string> = Record<PlatformLocale, T>

/** Maps any locale tag to a shipped platform locale. Unknown values fall back to Spanish. */
export function normalizePlatformLocale(locale?: string | null): PlatformLocale {
  const value = locale?.trim().toLowerCase() ?? ""
  if (value.startsWith("en")) return "en"
  if (value.startsWith("de")) return "de"
  if (value.startsWith("fr")) return "fr"
  if (value.startsWith("it")) return "it"
  return "es"
}

export function isEnglishLocale(locale?: string | null): boolean {
  return normalizePlatformLocale(locale) === "en"
}

export function pickLocaleCopy<T>(
  locale: string | null | undefined,
  copy: LocaleCopy<T>,
): T {
  return copy[normalizePlatformLocale(locale)]
}

export function dateLocaleTag(
  locale: string | null | undefined,
  spanishTag: string,
): string {
  return pickLocaleCopy(locale, {
    es: spanishTag,
    en: "en-US",
    de: "de-DE",
    fr: "fr-FR",
    it: "it-IT",
  })
}

export function numberLocaleTag(
  locale: string | null | undefined,
  spanishTag: string,
): string {
  return dateLocaleTag(locale, spanishTag)
}

export function collatorLocaleTag(locale?: string | null): string {
  return pickLocaleCopy(locale, {
    es: "es",
    en: "en",
    de: "de",
    fr: "fr",
    it: "it",
  })
}

export function yesNoLabel(value: boolean, locale?: string | null): string {
  return pickLocaleCopy(locale, {
    es: value ? "Sí" : "No",
    en: value ? "Yes" : "No",
    de: value ? "Ja" : "Nein",
    fr: value ? "Oui" : "Non",
    it: value ? "Sì" : "No",
  })
}
