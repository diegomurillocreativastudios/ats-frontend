import { describe, expect, it } from "vitest"
import { isVacancyClosedForAi } from "@/lib/vacancies/is-vacancy-closed-for-ai"

describe("isVacancyClosedForAi", () => {
  it("is false for an open vacancy", () => {
    expect(isVacancyClosedForAi({ isActive: true, status: "Open" })).toBe(false)
  })

  it("is false for Draft", () => {
    expect(isVacancyClosedForAi({ isActive: true, status: "Draft" })).toBe(false)
  })

  it("is true when finished", () => {
    expect(isVacancyClosedForAi({ isVacancyDone: true })).toBe(true)
  })

  it("is true when read-only", () => {
    expect(isVacancyClosedForAi({ readOnly: true })).toBe(true)
  })

  it("is true when inactive", () => {
    expect(isVacancyClosedForAi({ isActive: false })).toBe(true)
  })

  it("is true for status Closed set by edit, case-insensitive", () => {
    expect(isVacancyClosedForAi({ isActive: true, status: "Closed" })).toBe(true)
    expect(isVacancyClosedForAi({ status: " closed " })).toBe(true)
    expect(isVacancyClosedForAi({ status: { name: "Closed" } })).toBe(true)
  })

  it("is false for null / non-objects", () => {
    expect(isVacancyClosedForAi(null)).toBe(false)
    expect(isVacancyClosedForAi("closed")).toBe(false)
  })
})
