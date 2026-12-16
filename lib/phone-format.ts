import {
  AsYouType,
  getExampleNumber,
  isSupportedCountry,
  isValidPhoneNumber,
  type CountryCode,
} from "libphonenumber-js/max"
import mobileExamples from "libphonenumber-js/mobile/examples"

const FALLBACK_MIN_DIGITS = 4
const FALLBACK_MAX_DIGITS = 15
const FALLBACK_PLACEHOLDER = "1234 5678"

function resolveSupportedCountry(iso2: string): CountryCode | null {
  const normalized = iso2.trim().toUpperCase()
  if (normalized !== "" && isSupportedCountry(normalized)) {
    return normalized
  }
  return null
}

function getMaxPhoneDigits(country: CountryCode): number {
  const example = getExampleNumber(country, mobileExamples)
  if (!example) return FALLBACK_MAX_DIGITS
  const formattedDigits = sanitizePhoneDigits(example.formatNational()).length
  return Math.max(formattedDigits, example.nationalNumber.length)
}

function applyPlaceholderMask(digits: string, template: string): string {
  let result = ""
  let digitIndex = 0
  let pendingSeparator = ""

  for (const char of template) {
    if (digitIndex >= digits.length) break

    if (/\d/.test(char)) {
      result += pendingSeparator + digits[digitIndex]
      pendingSeparator = ""
      digitIndex += 1
    } else {
      pendingSeparator += char
    }
  }

  if (digitIndex < digits.length) {
    result += digits.slice(digitIndex)
  }

  return result
}

/**
 * Elimina cualquier carácter que no sea dígito ASCII (0-9).
 */
export function sanitizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, "")
}

/**
 * Limita los dígitos a la longitud máxima permitida para el país indicado.
 */
export function clampPhoneDigits(raw: string, iso2: string): string {
  const digits = sanitizePhoneDigits(raw)
  if (digits === "") return ""

  const country = resolveSupportedCountry(iso2)
  const maxDigits = country ? getMaxPhoneDigits(country) : FALLBACK_MAX_DIGITS

  return digits.slice(0, maxDigits)
}

/**
 * Formatea los dígitos nacionales según las reglas del país para mostrarlos en UI.
 */
export function formatNationalPhone(raw: string, iso2: string): string {
  const digits = clampPhoneDigits(raw, iso2)
  if (digits === "") return ""

  const country = resolveSupportedCountry(iso2)
  if (!country) return digits

  const formatted = new AsYouType(country).input(digits)
  if (formatted !== digits) return formatted

  return applyPlaceholderMask(digits, getPhonePlaceholder(country))
}

/**
 * Devuelve un ejemplo nacional formateado para usar como placeholder según el país.
 */
export function getPhonePlaceholder(iso2: string): string {
  const country = resolveSupportedCountry(iso2)
  if (!country) return FALLBACK_PLACEHOLDER

  const example = getExampleNumber(country, mobileExamples)
  return example ? example.formatNational() : FALLBACK_PLACEHOLDER
}

/**
 * Valida que el número nacional sea válido y tenga una longitud congruente con el país indicado.
 */
export function isValidNationalPhone(raw: string, iso2: string): boolean {
  const digits = sanitizePhoneDigits(raw)
  if (digits === "") return false

  const country = resolveSupportedCountry(iso2)
  if (!country) {
    return (
      digits.length >= FALLBACK_MIN_DIGITS &&
      digits.length <= FALLBACK_MAX_DIGITS
    )
  }

  return isValidPhoneNumber(digits, country)
}
