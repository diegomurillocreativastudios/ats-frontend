import { describe, expect, it } from "vitest"
import { buildRecruiterStagePutPayload } from "@/lib/recruiterStagePayload"

describe("buildRecruiterStagePutPayload", () => {
  it("omits isInterviewStage and isEvaluationStage so a rename or reorder cannot send false by default", () => {
    const payload = buildRecruiterStagePutPayload({
      name: "Interview",
      orderIndex: 3,
      isDefault: false,
      final: false,
      isHiredStage: false,
      isInterviewStage: true,
      isEvaluationStage: true,
    })

    expect(payload).toEqual({
      name: "Interview",
      orderIndex: 3,
      isDefault: false,
      final: false,
      isHiredStage: false,
    })
    expect(payload).not.toHaveProperty("isInterviewStage")
    expect(payload).not.toHaveProperty("isEvaluationStage")
  })
})
