import { resolveCountrySelectValue } from "@/lib/profile-form-options"

/**
 * Normalizes country strings for display in RRHH lists and profile views.
 * Returns the Spanish select label, or "—" when the value is not a known country.
 * Does not infer country from phone.
 */
export const normalizeCountryDisplay = (value: unknown): string => {
  const resolved = resolveCountrySelectValue(
    value == null ? "" : String(value)
  )
  return resolved || "—"
}

/**
 * Resolves a stored country value for display. Empty / unknown → "—".
 * Phone is ignored (kept as optional for call-site compatibility during migration).
 */
export const resolveCountryDisplay = (
  countryValue: unknown,
  _formattedPhone?: string
): string => normalizeCountryDisplay(countryValue)
