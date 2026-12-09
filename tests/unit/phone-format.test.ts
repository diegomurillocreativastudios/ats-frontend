import { describe, expect, it } from "vitest"
import {
  clampPhoneDigits,
  formatNationalPhone,
  getPhonePlaceholder,
  isValidNationalPhone,
  sanitizePhoneDigits,
} from "@/lib/phone-format"

describe("lib/phone-format", () => {
  it("elimina letras, espacios y símbolos", () => {
    expect(sanitizePhoneDigits("abc 7123-4567!@#")).toBe("71234567")
    expect(sanitizePhoneDigits("+503 (7123) 4567")).toBe("50371234567")
  })

  it("limita la cantidad de dígitos según el país", () => {
    expect(clampPhoneDigits("712345678901", "SV")).toBe("71234567")
    expect(clampPhoneDigits("2015550123999", "US")).toBe("2015550123")
    expect(clampPhoneDigits("5512345678999", "MX")).toBe("5512345678")
    expect(clampPhoneDigits("12345678901234567890", "XX")).toBe(
      "123456789012345"
    )
  })

  it("formatea el número nacional según el país", () => {
    expect(formatNationalPhone("71234567", "SV")).toBe("7123 4567")
    expect(formatNationalPhone("2015550123", "US")).toBe("(201) 555-0123")
    expect(formatNationalPhone("5512345678", "MX")).toBe("55 1234 5678")
    expect(formatNationalPhone("", "SV")).toBe("")
  })

  it("aplica la máscara del placeholder del país cuando el prefijo no coincide con AsYouType", () => {
    expect(formatNationalPhone("2323", "CD")).toBe("2323")
    expect(formatNationalPhone("23232", "CD")).toBe("2323 2")
    expect(formatNationalPhone("2323232323", "CD")).toBe("2323 232 323")
    expect(formatNationalPhone("12345678", "SV")).toBe("1234 5678")
    expect(formatNationalPhone("0000000000", "US")).toBe("(000) 000-0000")
  })

  it("genera placeholders congruentes con el país seleccionado", () => {
    const svPlaceholder = getPhonePlaceholder("SV")
    const usPlaceholder = getPhonePlaceholder("US")
    const mxPlaceholder = getPhonePlaceholder("MX")

    expect(sanitizePhoneDigits(svPlaceholder)).toHaveLength(8)
    expect(sanitizePhoneDigits(usPlaceholder)).toHaveLength(10)
    expect(sanitizePhoneDigits(mxPlaceholder)).toHaveLength(10)
    expect(svPlaceholder).not.toBe(usPlaceholder)
    expect(getPhonePlaceholder("XX")).toBe("1234 5678")
  })

  it("valida la longitud del número nacional por país", () => {
    expect(isValidNationalPhone("71234567", "SV")).toBe(true)
    expect(isValidNationalPhone("7123456", "SV")).toBe(false)
    expect(isValidNationalPhone("712345678", "SV")).toBe(false)

    expect(isValidNationalPhone("2015550123", "US")).toBe(true)
    expect(isValidNationalPhone("201555012", "US")).toBe(false)

    expect(isValidNationalPhone("", "SV")).toBe(false)
    expect(isValidNationalPhone("12345", "XX")).toBe(true)
    expect(isValidNationalPhone("123", "XX")).toBe(false)
  })
})
