import { describe, expect, it } from "vitest"

import {
  appendAllowedCountriesToPayload,
  isAllowedCountriesSelectionValid,
  normalizeAllowedCountryCodes,
  readVacancyAllowedCountries,
  sameAllowedCountries,
} from "@/lib/vacancies/allowed-countries"
import { normalizeOpportunityDetail } from "@/lib/api/public-vacancies"

describe("allowed countries helpers", () => {
  it("normalizes to unique upper-case ISO alpha-2 codes", () => {
    expect(normalizeAllowedCountryCodes(["sv", "HN", "SV", "xyz", "", null])).toEqual(["SV", "HN"])
    expect(normalizeAllowedCountryCodes(undefined)).toEqual([])
  })

  it("reads the API fields and treats legacy payloads as open to all", () => {
    expect(readVacancyAllowedCountries({ isOpenToAllCountries: false, allowedCountryCodes: ["SV", "MX"] })).toEqual({
      isOpenToAllCountries: false,
      allowedCountryCodes: ["SV", "MX"],
    })
    expect(readVacancyAllowedCountries({ isOpenToAllCountries: true, allowedCountryCodes: [] })).toEqual({
      isOpenToAllCountries: true,
      allowedCountryCodes: [],
    })
    expect(readVacancyAllowedCountries({})).toEqual({ isOpenToAllCountries: true, allowedCountryCodes: [] })
  })

  it("always sends both fields and clears the list when open to all", () => {
    const open: Record<string, unknown> = {}
    appendAllowedCountriesToPayload(open, { isOpenToAllCountries: true, allowedCountryCodes: ["SV"] })
    expect(open).toEqual({ isOpenToAllCountries: true, allowedCountryCodes: [] })

    const restricted: Record<string, unknown> = {}
    appendAllowedCountriesToPayload(restricted, {
      isOpenToAllCountries: false,
      allowedCountryCodes: ["sv", "HN", "SV"],
    })
    expect(restricted).toEqual({ isOpenToAllCountries: false, allowedCountryCodes: ["SV", "HN"] })
  })

  it("requires at least one country unless open to all", () => {
    expect(isAllowedCountriesSelectionValid({ isOpenToAllCountries: false, allowedCountryCodes: [] })).toBe(false)
    expect(isAllowedCountriesSelectionValid({ isOpenToAllCountries: false, allowedCountryCodes: ["SV"] })).toBe(true)
    expect(isAllowedCountriesSelectionValid({ isOpenToAllCountries: true, allowedCountryCodes: [] })).toBe(true)
  })

  it("compares selections ignoring order", () => {
    expect(
      sameAllowedCountries(
        { isOpenToAllCountries: false, allowedCountryCodes: ["SV", "HN"] },
        { isOpenToAllCountries: false, allowedCountryCodes: ["HN", "SV"] }
      )
    ).toBe(true)
  })

  it("exposes the fields on the public vacancy detail", () => {
    const detail = normalizeOpportunityDetail({
      id: "1",
      title: "Dev",
      countryCode: "US",
      isOpenToAllCountries: false,
      allowedCountryCodes: ["SV", "HN", "MX"],
    })
    expect(detail?.countryCode).toBe("US")
    expect(detail?.isOpenToAllCountries).toBe(false)
    expect(detail?.allowedCountryCodes).toEqual(["SV", "HN", "MX"])
  })
})
