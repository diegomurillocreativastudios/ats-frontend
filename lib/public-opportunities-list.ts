import { collatorLocaleTag, dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format"
import { formatCountryCodeLabel } from "@/lib/profile-form-options"
import { normalizeCountryCode } from "@/lib/vacancies/vacancy-location"

export interface OpportunitySearchableVacancy {
  title: string
  company: { name?: string | null }
}

export interface OpportunityCountryOption {
  code: string
  label: string
}

export interface OpportunityResultsRange {
  from: number
  to: number
  total: number
}

const SPANISH_ACCENT_FOLD: Record<string, string> = {
  á: "a",
  é: "e",
  í: "i",
  ó: "o",
  ú: "u",
  ü: "u",
  ñ: "n",
}

/**
 * Pliegue corto alineado al backend: trim, lower, áéíóúüñ → aeiouun.
 * No usa NFD (no pliega à â ã ni otros diacríticos).
 */
export function foldOpportunitySearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[áéíóúüñ]/g, (char) => SPANISH_ACCENT_FOLD[char] ?? char)
}

/**
 * Normaliza el texto de búsqueda y comprueba título o empresa.
 */
export function vacancyMatchesSearch(
  vacancy: OpportunitySearchableVacancy,
  query: string
): boolean {
  const normalizedQuery = foldOpportunitySearchText(query)
  if (!normalizedQuery) return true

  const title = foldOpportunitySearchText(vacancy.title)
  const company = foldOpportunitySearchText(vacancy.company.name ?? "")

  return title.includes(normalizedQuery) || company.includes(normalizedQuery)
}

/**
 * Calcula el rango visible de una página. `from` y `to` son 1-based.
 */
export function getOpportunityResultsRange(
  page: number,
  pageSize: number,
  totalCount: number
): OpportunityResultsRange {
  if (totalCount <= 0 || pageSize <= 0 || page <= 0) {
    return { from: 0, to: 0, total: Math.max(0, totalCount) }
  }

  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, totalCount)

  return { from, to, total: totalCount }
}

function toCountryOption(
  code: string | null | undefined,
  label?: string | null,
  locale?: string | null,
): OpportunityCountryOption | null {
  const normalizedCode = normalizeCountryCode(code)
  if (!normalizedCode) return null

  const normalizedLabel = label?.trim()
  return {
    code: normalizedCode,
    label: normalizedLabel || formatCountryCodeLabel(normalizedCode, locale),
  }
}

/**
 * Une países ya vistos, los de la página actual y el filtro seleccionado
 * para que el select no se quede con una sola opción al filtrar.
 */
export function mergeCountryFilterOptions(
  current: OpportunityCountryOption[],
  items: Array<{ countryCode?: string | null; countryLabel?: string | null }>,
  selected?: { code?: string | null; label?: string | null },
  locale?: string | null,
): OpportunityCountryOption[] {
  const options = new Map<string, OpportunityCountryOption>()

  for (const option of current) {
    const next = toCountryOption(option.code, option.label, locale)
    if (next) options.set(next.code, next)
  }

  for (const item of items) {
    const next = toCountryOption(item.countryCode, item.countryLabel, locale)
    if (next && !options.has(next.code)) options.set(next.code, next)
  }

  const selectedOption = toCountryOption(selected?.code, selected?.label, locale)
  if (selectedOption && !options.has(selectedOption.code)) {
    options.set(selectedOption.code, selectedOption)
  }

  const sortTag = collatorLocaleTag(locale)
  return [...options.values()].sort((left, right) =>
    left.label.localeCompare(right.label, sortTag)
  )
}
