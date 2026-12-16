import { describe, expect, it } from "vitest"
import {
  buildAssessmentCompletedByApplication,
  getEvaluationFollowUpPreview,
  resolveEvaluationKanbanCardControls,
} from "@/lib/recruiter/evaluation-follow-up"

describe("resolveEvaluationKanbanCardControls", () => {
  it("hides follow-up on other stages until the assessment is completed", () => {
    expect(
      resolveEvaluationKanbanCardControls({
        isEvaluationStage: false,
        assessmentCompleted: false,
        assignmentsReady: true,
      })
    ).toEqual({ showStatusSelect: true, showFollowUp: false })
  })

  it("keeps follow-up on other stages after the assessment is completed", () => {
    expect(
      resolveEvaluationKanbanCardControls({
        isEvaluationStage: false,
        assessmentCompleted: true,
        assignmentsReady: true,
      })
    ).toEqual({ showStatusSelect: true, showFollowUp: true })
  })

  it("keeps the status select visible until assignments are ready", () => {
    expect(
      resolveEvaluationKanbanCardControls({
        isEvaluationStage: true,
        assessmentCompleted: false,
        assignmentsReady: false,
      })
    ).toEqual({ showStatusSelect: true, showFollowUp: true })
  })

  it("hides the status select until the assessment is completed", () => {
    expect(
      resolveEvaluationKanbanCardControls({
        isEvaluationStage: true,
        assessmentCompleted: false,
        assignmentsReady: true,
      })
    ).toEqual({ showStatusSelect: false, showFollowUp: true })
  })

  it("shows both controls when the assessment is completed", () => {
    expect(
      resolveEvaluationKanbanCardControls({
        isEvaluationStage: true,
        assessmentCompleted: true,
        assignmentsReady: true,
      })
    ).toEqual({ showStatusSelect: true, showFollowUp: true })
  })
})

describe("buildAssessmentCompletedByApplication", () => {
  it("marks an application completed when any row is completed", () => {
    const map = buildAssessmentCompletedByApplication([
      { applicationId: "app-1", completed: false },
      { applicationId: "app-1", completed: true },
      { applicationId: "app-2", completed: false },
    ])
    expect(map.get("app-1")).toBe(true)
    expect(map.get("app-2")).toBe(false)
    expect(map.has("app-3")).toBe(false)
  })
})

describe("getEvaluationFollowUpPreview", () => {
  it("returns fixtures for tests", () => {
    const pending = getEvaluationFollowUpPreview("app-1", "not_started")
    expect(pending.questions).toEqual([])
    const done = getEvaluationFollowUpPreview("app-2", "completed")
    expect(done.score).toBe(51)
    expect(done.questions).toHaveLength(3)
  })
})
