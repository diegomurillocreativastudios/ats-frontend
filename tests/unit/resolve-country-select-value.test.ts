import { describe, expect, it } from "vitest"
import { resolveCountryDisplay } from "@/lib/normalizeCountryDisplay"
import { resolveCountrySelectValue } from "@/lib/profile-form-options"

describe("resolveCountrySelectValue", () => {
  it("maps English, ISO2 and Spanish labels to the Spanish select value for Mexico", () => {
    expect(resolveCountrySelectValue("Mexico")).toBe("México")
    expect(resolveCountrySelectValue("MX")).toBe("México")
    expect(resolveCountrySelectValue("México")).toBe("México")
    expect(resolveCountrySelectValue("mexicano")).toBe("México")
  })

  it("maps El Salvador signals including ISO and gentilics", () => {
    expect(resolveCountrySelectValue("El Salvador")).toBe("El Salvador")
    expect(resolveCountrySelectValue("SV")).toBe("El Salvador")
    expect(resolveCountrySelectValue("Salvadoreño")).toBe("El Salvador")
    expect(resolveCountrySelectValue("San Salvador, El Salvador")).toBe(
      "El Salvador"
    )
  })

  it("maps United States aliases to Estados Unidos", () => {
    expect(resolveCountrySelectValue("United States")).toBe("Estados Unidos")
    expect(resolveCountrySelectValue("US")).toBe("Estados Unidos")
    expect(resolveCountrySelectValue("USA")).toBe("Estados Unidos")
    expect(resolveCountrySelectValue("estadounidense")).toBe("Estados Unidos")
  })

  it("maps Russia / Rusia / RU (CV con nacionalidad rusa)", () => {
    expect(resolveCountrySelectValue("Russia")).toBe("Rusia")
    expect(resolveCountrySelectValue("Rusia")).toBe("Rusia")
    expect(resolveCountrySelectValue("RU")).toBe("Rusia")
  })

  it("returns empty for cities or blank values", () => {
    expect(resolveCountrySelectValue("")).toBe("")
    expect(resolveCountrySelectValue("   ")).toBe("")
    expect(resolveCountrySelectValue(null)).toBe("")
    expect(resolveCountrySelectValue(undefined)).toBe("")
    expect(resolveCountrySelectValue("San Salvador")).toBe("")
  })
})

describe("resolveCountryDisplay", () => {
  it("does not invent El Salvador from a +503 phone when country is empty", () => {
    expect(resolveCountryDisplay("", "+503 7000 0000")).toBe("—")
    expect(resolveCountryDisplay(null, "+503 7000 0000")).toBe("—")
    expect(resolveCountryDisplay(undefined, "+503 2222 3333")).toBe("—")
  })

  it("shows the Spanish label when the stored country is canonical English", () => {
    expect(resolveCountryDisplay("Mexico")).toBe("México")
    expect(resolveCountryDisplay("El Salvador", "+503 7000 0000")).toBe(
      "El Salvador"
    )
  })
})
