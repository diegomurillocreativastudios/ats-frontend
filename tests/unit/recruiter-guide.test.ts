import { describe, expect, it } from "vitest"
import {
  hasRecruiterGuideContent,
  readRecruiterGuide,
} from "@/lib/vacancies/recruiter-guide"

describe("readRecruiterGuide", () => {
  it("returns null when recruiterGuide is missing", () => {
    expect(readRecruiterGuide({})).toBeNull()
    expect(readRecruiterGuide({ recruiterGuide: null })).toBeNull()
  })

  it("returns null when all three fields are empty", () => {
    expect(
      readRecruiterGuide({
        recruiterGuide: { probeFocus: "", approach: "  ", fitnessChecks: null },
      })
    ).toBeNull()
  })

  it("returns partial guide with only filled fields", () => {
    expect(
      readRecruiterGuide({
        recruiterGuide: {
          probeFocus: "Profundizar liderazgo",
          approach: null,
          fitnessChecks: "  ",
        },
      })
    ).toEqual({
      probeFocus: "Profundizar liderazgo",
      approach: null,
      fitnessChecks: null,
    })
  })

  it("reads snake_case keys", () => {
    expect(
      readRecruiterGuide({
        recruiter_guide: {
          probe_focus: "A",
          approach: "B",
          fitness_checks: "C",
        },
      })
    ).toEqual({
      probeFocus: "A",
      approach: "B",
      fitnessChecks: "C",
    })
  })
})

describe("hasRecruiterGuideContent", () => {
  it("is false for null or empty", () => {
    expect(hasRecruiterGuideContent(null)).toBe(false)
    expect(
      hasRecruiterGuideContent({
        probeFocus: null,
        approach: null,
        fitnessChecks: null,
      })
    ).toBe(false)
  })

  it("is true when any field has text", () => {
    expect(
      hasRecruiterGuideContent({
        probeFocus: null,
        approach: "Cómo hablar de seniority",
        fitnessChecks: null,
      })
    ).toBe(true)
  })
})
