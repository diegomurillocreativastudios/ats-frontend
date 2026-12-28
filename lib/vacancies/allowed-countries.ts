import { normalizeCountryCode } from "@/lib/vacancies/vacancy-location"
import { formatCountryCodeLabel } from "@/lib/profile-form-options"

export interface VacancyAllowedCountriesSelection {
  isOpenToAllCountries: boolean
  allowedCountryCodes: string[]
}

/** Public tag shows at most this many country names before "+N". */
export const ALLOWED_COUNTRIES_TAG_VISIBLE = 3

/** ISO alpha-2, upper-cased, de-duplicated, invalid values dropped. */
export function normalizeAllowedCountryCodes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of raw) {
    const code = normalizeCountryCode(item)
    if (!code || seen.has(code)) continue
    seen.add(code)
    result.push(code)
  }
  return result
}

function readBoolean(raw: unknown): boolean | undefined {
  if (typeof raw === "boolean") return raw
  if (raw === "true") return true
  if (raw === "false") return false
  return undefined
}

/**
 * Reads the allowed-countries fields from an API record (camelCase or snake_case).
 * Legacy payloads without the fields are treated as open to all countries.
 */
export function readVacancyAllowedCountries(
  record: Record<string, unknown> | null | undefined
): VacancyAllowedCountriesSelection {
  if (!record) return { isOpenToAllCountries: true, allowedCountryCodes: [] }
  const allowedCountryCodes = normalizeAllowedCountryCodes(
    record.allowedCountryCodes ?? record.allowed_country_codes
  )
  const explicit = readBoolean(record.isOpenToAllCountries ?? record.is_open_to_all_countries)
  const isOpenToAllCountries = explicit ?? allowedCountryCodes.length === 0
  return {
    isOpenToAllCountries,
    allowedCountryCodes: isOpenToAllCountries ? [] : allowedCountryCodes,
  }
}

/** Always sends both fields; the open flag wins and clears the list. */
export function appendAllowedCountriesToPayload(
  payload: Record<string, unknown>,
  selection: VacancyAllowedCountriesSelection
): void {
  payload.isOpenToAllCountries = selection.isOpenToAllCountries
  payload.allowedCountryCodes = selection.isOpenToAllCountries
    ? []
    : normalizeAllowedCountryCodes(selection.allowedCountryCodes)
}

export function isAllowedCountriesSelectionValid(
  selection: VacancyAllowedCountriesSelection
): boolean {
  return (
    selection.isOpenToAllCountries ||
    normalizeAllowedCountryCodes(selection.allowedCountryCodes).length > 0
  )
}

export function sameAllowedCountries(
  a: VacancyAllowedCountriesSelection,
  b: VacancyAllowedCountriesSelection
): boolean {
  if (a.isOpenToAllCountries !== b.isOpenToAllCountries) return false
  const left = [...normalizeAllowedCountryCodes(a.allowedCountryCodes)].sort()
  const right = [...normalizeAllowedCountryCodes(b.allowedCountryCodes)].sort()
  return left.length === right.length && left.every((code, i) => code === right[i])
}

export function allowedCountryNames(codes: string[], locale?: string | null): string[] {
  return codes.map((code) => formatCountryCodeLabel(code, locale))
}
