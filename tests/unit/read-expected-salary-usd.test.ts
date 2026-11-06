import { describe, expect, it } from "vitest"
import { readExpectedSalaryUsdDisplay } from "@/lib/rrhh/read-expected-salary-usd"

describe("readExpectedSalaryUsdDisplay", () => {
  it("formats a positive expectedSalaryUsd", () => {
    expect(readExpectedSalaryUsdDisplay({ expectedSalaryUsd: 2500 })).toBe(
      "$2,500 USD"
    )
  })

  it("formats zero", () => {
    expect(readExpectedSalaryUsdDisplay({ expectedSalaryUsd: 0 })).toBe("$0 USD")
  })

  it("reads PascalCase ExpectedSalaryUsd", () => {
    expect(readExpectedSalaryUsdDisplay({ ExpectedSalaryUsd: 1800 })).toBe(
      "$1,800 USD"
    )
  })

  it("returns null when missing, null, NaN, or negative", () => {
    expect(readExpectedSalaryUsdDisplay({})).toBeNull()
    expect(readExpectedSalaryUsdDisplay({ expectedSalaryUsd: null })).toBeNull()
    expect(readExpectedSalaryUsdDisplay({ expectedSalaryUsd: Number.NaN })).toBeNull()
    expect(readExpectedSalaryUsdDisplay({ expectedSalaryUsd: -50 })).toBeNull()
    expect(readExpectedSalaryUsdDisplay(null)).toBeNull()
  })
})
