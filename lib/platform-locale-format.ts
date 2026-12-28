/** Maps the environment locale to the Intl tags already used in Spanish. */
export function isEnglishLocale(locale?: string | null): boolean {
  return Boolean(locale?.toLowerCase().startsWith("en"))
}

export function dateLocaleTag(
  locale: string | null | undefined,
  spanishTag: string,
): string {
  return isEnglishLocale(locale) ? "en-US" : spanishTag
}

export function numberLocaleTag(
  locale: string | null | undefined,
  spanishTag: string,
): string {
  return isEnglishLocale(locale) ? "en-US" : spanishTag
}

export function yesNoLabel(value: boolean, locale?: string | null): string {
  if (isEnglishLocale(locale)) return value ? "Yes" : "No"
  return value ? "Sí" : "No"
}
