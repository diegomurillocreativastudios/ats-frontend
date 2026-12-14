import { describe, expect, it } from "vitest"
import {
  assessmentStageIdsFromTab,
  shouldShowAssessmentSendButton,
} from "@/lib/pruebas/auto-assign-stage"

function test(over: Record<string, unknown>) {
  return {
    testId: "t",
    title: "T",
    type: "Technical",
    origin: "Manual",
    status: "Published",
    versionNumber: 1,
    linkId: "l1",
    linkActive: true,
    autoAssign: false,
    autoAssignStageId: null,
    effectiveAutoAssignStage: { id: "s1", name: "Postulados" },
    ...over,
  } as never
}

describe("assessmentStageIdsFromTab", () => {
  it("collects effective stages of active linked tests", () => {
    const ids = assessmentStageIdsFromTab({
      tests: [
        test({}),
        test({ linkId: "l2", effectiveAutoAssignStage: { id: "s2", name: "B" } }),
      ],
    })
    expect([...ids].sort()).toEqual(["s1", "s2"])
  })

  it("ignores inactive, unlinked or stage-less tests", () => {
    const ids = assessmentStageIdsFromTab({
      tests: [
        test({ linkActive: false }),
        test({ linkId: null }),
        test({ effectiveAutoAssignStage: null }),
      ],
    })
    expect(ids.size).toBe(0)
  })

  it("handles null tab", () => {
    expect(assessmentStageIdsFromTab(null).size).toBe(0)
  })
})

describe("shouldShowAssessmentSendButton", () => {
  const base = { isEvaluationStage: false, hasAssessmentsForStage: false, applicationId: "a1", readOnly: false }
  it("shows for evaluation stage (legacy) or stage with assessments", () => {
    expect(shouldShowAssessmentSendButton({ ...base, isEvaluationStage: true })).toBe(true)
    expect(shouldShowAssessmentSendButton({ ...base, hasAssessmentsForStage: true })).toBe(true)
  })
  it("hides otherwise, without application or when read-only", () => {
    expect(shouldShowAssessmentSendButton(base)).toBe(false)
    expect(shouldShowAssessmentSendButton({ ...base, isEvaluationStage: true, applicationId: null })).toBe(false)
    expect(shouldShowAssessmentSendButton({ ...base, isEvaluationStage: true, readOnly: true })).toBe(false)
  })
})
