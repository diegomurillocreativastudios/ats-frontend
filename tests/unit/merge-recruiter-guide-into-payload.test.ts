import { describe, expect, it } from "vitest"
import {
  mergeRecruiterGuideIntoTechnicalSheetPayload,
  pickRecruiterGuideFromVacancyDetail,
} from "@/lib/technical-sheet/merge-recruiter-guide-into-payload"

describe("mergeRecruiterGuideIntoTechnicalSheetPayload", () => {
  it("returns payload unchanged when guide is null", () => {
    const payload = { candidate: { firstName: "Ada" } }
    expect(mergeRecruiterGuideIntoTechnicalSheetPayload(payload, null)).toBe(payload)
  })

  it("returns payload unchanged when all guide fields are empty", () => {
    const payload = { candidate: { firstName: "Ada" } }
    expect(
      mergeRecruiterGuideIntoTechnicalSheetPayload(payload, {
        probeFocus: null,
        approach: null,
        fitnessChecks: null,
      })
    ).toBe(payload)
  })

  it("writes recruiterGuide under match and keeps existing match fields", () => {
    const guide = {
      probeFocus: "AWS",
      approach: null,
      fitnessChecks: "Seguridad",
    }
    const next = mergeRecruiterGuideIntoTechnicalSheetPayload(
      { match: { score: 0.9 }, candidate: { firstName: "Ada" } },
      guide
    )
    expect(next.match).toEqual({
      score: 0.9,
      recruiterGuide: guide,
    })
  })
})

describe("pickRecruiterGuideFromVacancyDetail", () => {
  const guide = {
    probeFocus: "Profundizar cloud",
    approach: "Casos concretos",
    fitnessChecks: "Disponibilidad",
  }

  it("picks from applicants by candidateProfileId", () => {
    expect(
      pickRecruiterGuideFromVacancyDetail(
        {
          applicants: [
            { candidateProfileId: "other", recruiterGuide: null },
            { candidateProfileId: "cp-1", recruiterGuide: guide },
          ],
        },
        "cp-1"
      )
    ).toEqual(guide)
  })

  it("picks from aiMatchSuggestions when not in applicants", () => {
    expect(
      pickRecruiterGuideFromVacancyDetail(
        {
          applicants: [],
          aiMatchSuggestions: [{ candidateProfileId: "cp-2", recruiterGuide: guide }],
        },
        "cp-2"
      )
    ).toEqual(guide)
  })

  it("returns null when guide is missing or empty", () => {
    expect(
      pickRecruiterGuideFromVacancyDetail(
        { applicants: [{ candidateProfileId: "cp-1", recruiterGuide: null }] },
        "cp-1"
      )
    ).toBeNull()
    expect(pickRecruiterGuideFromVacancyDetail({ applicants: [] }, "cp-1")).toBeNull()
  })
})
