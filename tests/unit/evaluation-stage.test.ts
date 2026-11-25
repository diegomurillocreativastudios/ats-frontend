import { describe, expect, it } from "vitest"
import {
  applyEvaluationStageToggleLocal,
  canEnableEvaluationStage,
  isEvaluationPipelineStage,
  readIsEvaluationStageFromApi,
} from "@/lib/recruiter/evaluation-stage"

describe("readIsEvaluationStageFromApi", () => {
  it("reads camelCase, snake_case, and PascalCase flags", () => {
    expect(readIsEvaluationStageFromApi({ isEvaluationStage: true })).toBe(true)
    expect(readIsEvaluationStageFromApi({ is_evaluation_stage: true })).toBe(
      true
    )
    expect(readIsEvaluationStageFromApi({ IsEvaluationStage: true })).toBe(
      true
    )
    expect(readIsEvaluationStageFromApi({ name: "Evaluation" })).toBe(false)
  })
})

describe("evaluation stage flag compatibility", () => {
  it("does not enable evaluation on interview, final, or hired stages", () => {
    expect(
      canEnableEvaluationStage({
        final: true,
        isHiredStage: false,
        isInterviewStage: false,
      })
    ).toBe(false)
    expect(
      canEnableEvaluationStage({
        final: false,
        isHiredStage: true,
        isInterviewStage: false,
      })
    ).toBe(false)
    expect(
      canEnableEvaluationStage({
        final: false,
        isHiredStage: false,
        isInterviewStage: true,
      })
    ).toBe(false)
    expect(
      canEnableEvaluationStage({
        final: false,
        isHiredStage: false,
        isInterviewStage: false,
      })
    ).toBe(true)
  })

  it("never treats a name as evaluation identity", () => {
    expect(isEvaluationPipelineStage({ isEvaluationStage: false })).toBe(false)
    expect(isEvaluationPipelineStage({ isEvaluationStage: true })).toBe(true)
  })
})

describe("applyEvaluationStageToggleLocal", () => {
  it("clears the previous evaluation stage when enabling another", () => {
    const next = applyEvaluationStageToggleLocal(
      [
        { id: "a", isEvaluationStage: true },
        { id: "b", isEvaluationStage: false },
      ],
      "b",
      true
    )
    expect(next.find((s) => s.id === "a")?.isEvaluationStage).toBe(false)
    expect(next.find((s) => s.id === "b")?.isEvaluationStage).toBe(true)
  })

  it("only clears the target when disabling", () => {
    const next = applyEvaluationStageToggleLocal(
      [
        { id: "a", isEvaluationStage: true },
        { id: "b", isEvaluationStage: false },
      ],
      "a",
      false
    )
    expect(next.find((s) => s.id === "a")?.isEvaluationStage).toBe(false)
    expect(next.find((s) => s.id === "b")?.isEvaluationStage).toBe(false)
  })
})
