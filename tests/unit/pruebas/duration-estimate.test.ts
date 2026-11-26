import { describe, expect, it } from "vitest"

import { normalizeWizardDraft } from "@/lib/api/recruiter-assessment-wizard"
import { normalizeDurationEstimate } from "@/lib/pruebas/duration-estimate"

describe("normalizeDurationEstimate", () => {
  it("normalizes a valid estimate with warnings", () => {
    const result = normalizeDurationEstimate({
      estimatedMinutes: 45,
      configuredMinutes: 30,
      maxMinutes: 120,
      warnings: ["exceeds_configured_duration", "unknown_warning"],
    })

    expect(result).toEqual({
      estimatedMinutes: 45,
      configuredMinutes: 30,
      maxMinutes: 120,
      warnings: ["exceeds_configured_duration"],
    })
  })

  it("returns null when raw is null or missing estimatedMinutes", () => {
    expect(normalizeDurationEstimate(null)).toBeNull()
    expect(normalizeDurationEstimate({})).toBeNull()
  })

  it("propagates durationEstimate inside normalizeWizardDraft", () => {
    const draft = normalizeWizardDraft({
      id: "draft-1",
      vacancyId: "vac-1",
      status: "InProgress",
      currentStep: 2,
      config: {},
      stepErrors: {},
      durationEstimate: {
        estimatedMinutes: 15,
        configuredMinutes: 30,
        maxMinutes: 120,
        warnings: [],
      },
    })

    expect(draft.durationEstimate).toEqual({
      estimatedMinutes: 15,
      configuredMinutes: 30,
      maxMinutes: 120,
      warnings: [],
    })
  })
})
