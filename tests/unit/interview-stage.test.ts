import { describe, expect, it } from "vitest"
import {
  applyHiredStageToggleLocal,
  applyInterviewDoneToggleLocal,
  applyInterviewStageToggleLocal,
  buildActiveInterviewIdByCandidate,
  canEnableFinalOrHiredStage,
  canEnableInterviewStage,
  canShowInterviewFeedbackAction,
  isInterviewPipelineStage,
  pickActiveInterviewForCandidate,
  readHasInterviewFeedbackFromApplicant,
  readInterviewDoneFromApplicant,
  readIsInterviewStageFromApi,
  resolveInterviewKanbanCardControls,
  validateInterviewStageLeaveMove,
  type InterviewCardRef,
} from "@/lib/recruiter/interview-stage"

const catalog = [
  { id: "s1", name: "Screening", orderIndex: 1, final: false, isHiredStage: false },
  {
    id: "s2",
    name: "Interview",
    orderIndex: 2,
    final: false,
    isHiredStage: false,
    isInterviewStage: true,
  },
  { id: "s3", name: "Offer", orderIndex: 3, final: false, isHiredStage: false },
  {
    id: "s4",
    name: "Hired",
    orderIndex: 4,
    final: true,
    isHiredStage: true,
  },
  {
    id: "s5",
    name: "Rejected",
    orderIndex: 5,
    final: true,
    isHiredStage: false,
  },
] as const

describe("readIsInterviewStageFromApi", () => {
  it("reads camelCase, snake_case, and PascalCase flags", () => {
    expect(readIsInterviewStageFromApi({ isInterviewStage: true })).toBe(true)
    expect(readIsInterviewStageFromApi({ is_interview_stage: true })).toBe(true)
    expect(readIsInterviewStageFromApi({ IsInterviewStage: true })).toBe(true)
    expect(readIsInterviewStageFromApi({ name: "Interview" })).toBe(false)
  })
})

describe("interview stage flag compatibility", () => {
  it("does not enable interview on a final, hired, or evaluation stage", () => {
    expect(canEnableInterviewStage({ final: true, isHiredStage: false })).toBe(
      false
    )
    expect(canEnableInterviewStage({ final: false, isHiredStage: true })).toBe(
      false
    )
    expect(
      canEnableInterviewStage({
        final: false,
        isHiredStage: false,
        isEvaluationStage: true,
      })
    ).toBe(false)
    expect(canEnableInterviewStage({ final: false, isHiredStage: false })).toBe(
      true
    )
  })

  it("does not enable final or hired on the interview or evaluation stage", () => {
    expect(canEnableFinalOrHiredStage({ isInterviewStage: true })).toBe(false)
    expect(canEnableFinalOrHiredStage({ isEvaluationStage: true })).toBe(false)
    expect(canEnableFinalOrHiredStage({ isInterviewStage: false })).toBe(true)
  })

  it("never treats a name as interview identity", () => {
    expect(isInterviewPipelineStage({ isInterviewStage: false })).toBe(false)
    expect(isInterviewPipelineStage({ isInterviewStage: true })).toBe(true)
  })
})

describe("applyInterviewStageToggleLocal", () => {
  it("clears the previous interview stage when enabling another", () => {
    const next = applyInterviewStageToggleLocal(
      [
        { id: "a", isInterviewStage: true },
        { id: "b", isInterviewStage: false },
      ],
      "b",
      true
    )
    expect(next.find((s) => s.id === "a")?.isInterviewStage).toBe(false)
    expect(next.find((s) => s.id === "b")?.isInterviewStage).toBe(true)
  })
})

describe("applyHiredStageToggleLocal", () => {
  it("clears the previous hired stage when enabling another", () => {
    const next = applyHiredStageToggleLocal(
      [
        { id: "a", isHiredStage: true },
        { id: "b", isHiredStage: false },
      ],
      "b",
      true
    )
    expect(next.find((s) => s.id === "a")?.isHiredStage).toBe(false)
    expect(next.find((s) => s.id === "b")?.isHiredStage).toBe(true)
  })

  it("only clears the target when disabling", () => {
    const next = applyHiredStageToggleLocal(
      [
        { id: "a", isHiredStage: true },
        { id: "b", isHiredStage: false },
      ],
      "a",
      false
    )
    expect(next.find((s) => s.id === "a")?.isHiredStage).toBe(false)
    expect(next.find((s) => s.id === "b")?.isHiredStage).toBe(false)
  })
})

describe("applyInterviewDoneToggleLocal", () => {
  it("clears the previous interview-done status when enabling another", () => {
    const next = applyInterviewDoneToggleLocal(
      [
        { id: "a", isInterviewDone: true },
        { id: "b", isInterviewDone: false },
      ],
      "b",
      true
    )
    expect(next.find((s) => s.id === "a")?.isInterviewDone).toBe(false)
    expect(next.find((s) => s.id === "b")?.isInterviewDone).toBe(true)
  })
})

describe("readInterviewDoneFromApplicant", () => {
  it("reads camelCase and snake_case flags", () => {
    expect(readInterviewDoneFromApplicant({ interviewDone: true })).toBe(true)
    expect(readInterviewDoneFromApplicant({ interview_done: true })).toBe(true)
    expect(readInterviewDoneFromApplicant({ InterviewDone: true })).toBe(true)
    expect(readInterviewDoneFromApplicant({})).toBe(false)
  })
})

describe("readHasInterviewFeedbackFromApplicant", () => {
  it("reads camelCase, snake_case, and PascalCase flags", () => {
    expect(
      readHasInterviewFeedbackFromApplicant({ hasInterviewFeedback: true })
    ).toBe(true)
    expect(
      readHasInterviewFeedbackFromApplicant({ has_interview_feedback: true })
    ).toBe(true)
    expect(
      readHasInterviewFeedbackFromApplicant({ HasInterviewFeedback: true })
    ).toBe(true)
    expect(readHasInterviewFeedbackFromApplicant({})).toBe(false)
  })
})

describe("validateInterviewStageLeaveMove", () => {
  it("allows moving into the interview stage without flags", () => {
    expect(
      validateInterviewStageLeaveMove({
        current: "s1",
        target: "s2",
        catalog,
        interviewDone: false,
        hasInterviewFeedback: false,
      })
    ).toEqual({ allowed: true, code: "ok" })
  })

  it("allows moving backward from interview without flags", () => {
    expect(
      validateInterviewStageLeaveMove({
        current: "s2",
        target: "s1",
        catalog,
        interviewDone: false,
        hasInterviewFeedback: false,
      })
    ).toEqual({ allowed: true, code: "ok" })
  })

  it("allows rejecting from interview without flags", () => {
    expect(
      validateInterviewStageLeaveMove({
        current: "s2",
        target: "s5",
        catalog,
        interviewDone: false,
        hasInterviewFeedback: false,
      })
    ).toEqual({ allowed: true, code: "ok" })
  })

  it("blocks forward leave without interviewDone", () => {
    expect(
      validateInterviewStageLeaveMove({
        current: "s2",
        target: "s3",
        catalog,
        interviewDone: false,
        hasInterviewFeedback: false,
      })
    ).toEqual({ allowed: false, code: "interview_not_done" })
  })

  it("blocks forward leave without feedback when interviewDone", () => {
    expect(
      validateInterviewStageLeaveMove({
        current: "s2",
        target: "s3",
        catalog,
        interviewDone: true,
        hasInterviewFeedback: false,
      })
    ).toEqual({ allowed: false, code: "interview_feedback_required" })
  })

  it("allows forward leave when both flags are true", () => {
    expect(
      validateInterviewStageLeaveMove({
        current: "s2",
        target: "s3",
        catalog,
        interviewDone: true,
        hasInterviewFeedback: true,
      })
    ).toEqual({ allowed: true, code: "ok" })
  })
})

describe("canShowInterviewFeedbackAction", () => {
  it("shows the button only on the interview stage with interviewDone and an application id", () => {
    expect(
      canShowInterviewFeedbackAction({
        isInterviewStage: true,
        interviewDone: true,
        applicationId: "app-1",
        readOnly: false,
      })
    ).toBe(true)
  })

  it("hides the button when interviewDone is false", () => {
    expect(
      canShowInterviewFeedbackAction({
        isInterviewStage: true,
        interviewDone: false,
        applicationId: "app-1",
        readOnly: false,
      })
    ).toBe(false)
  })

  it("hides the button on other stages", () => {
    expect(
      canShowInterviewFeedbackAction({
        isInterviewStage: false,
        interviewDone: true,
        applicationId: "app-1",
        readOnly: false,
      })
    ).toBe(false)
  })

  it("hides the button on a read-only vacancy", () => {
    expect(
      canShowInterviewFeedbackAction({
        isInterviewStage: true,
        interviewDone: true,
        applicationId: "app-1",
        readOnly: true,
      })
    ).toBe(false)
  })

  it("hides the button without applicationId", () => {
    expect(
      canShowInterviewFeedbackAction({
        isInterviewStage: true,
        interviewDone: true,
        applicationId: "  ",
        readOnly: false,
      })
    ).toBe(false)
  })
})

function interviewRef(
  partial: Partial<InterviewCardRef> & Pick<InterviewCardRef, "id" | "status">
): InterviewCardRef {
  return {
    candidateProfileId: "cand-1",
    scheduledAtUtc: "2026-01-01T10:00:00.000Z",
    createdAtUtc: "2026-01-01T09:00:00.000Z",
    ...partial,
  }
}

describe("pickActiveInterviewForCandidate", () => {
  it("returns null without a candidate profile id", () => {
    expect(
      pickActiveInterviewForCandidate(
        [interviewRef({ id: "i1", status: "Scheduled" })],
        null
      )
    ).toBeNull()
  })

  it("ignores cancelled interviews and returns schedule when only cancelled", () => {
    expect(
      pickActiveInterviewForCandidate(
        [interviewRef({ id: "i1", status: "Cancelled" })],
        "cand-1"
      )
    ).toBeNull()
  })

  it("treats NoShow as an active interview", () => {
    const active = pickActiveInterviewForCandidate(
      [interviewRef({ id: "i1", status: "NoShow" })],
      "cand-1"
    )
    expect(active?.id).toBe("i1")
  })

  it("picks the latest scheduled active interview for the candidate", () => {
    const active = pickActiveInterviewForCandidate(
      [
        interviewRef({
          id: "older",
          status: "Scheduled",
          scheduledAtUtc: "2026-01-01T10:00:00.000Z",
        }),
        interviewRef({
          id: "newer",
          status: "Completed",
          scheduledAtUtc: "2026-02-01T10:00:00.000Z",
        }),
        interviewRef({
          id: "other",
          status: "Scheduled",
          candidateProfileId: "cand-2",
          scheduledAtUtc: "2026-03-01T10:00:00.000Z",
        }),
        interviewRef({
          id: "cancelled-late",
          status: "Cancelled",
          scheduledAtUtc: "2026-04-01T10:00:00.000Z",
        }),
      ],
      "cand-1"
    )
    expect(active?.id).toBe("newer")
  })

  it("breaks ties with createdAtUtc", () => {
    const active = pickActiveInterviewForCandidate(
      [
        interviewRef({
          id: "a",
          status: "Scheduled",
          scheduledAtUtc: "2026-01-01T10:00:00.000Z",
          createdAtUtc: "2026-01-01T08:00:00.000Z",
        }),
        interviewRef({
          id: "b",
          status: "Scheduled",
          scheduledAtUtc: "2026-01-01T10:00:00.000Z",
          createdAtUtc: "2026-01-01T09:00:00.000Z",
        }),
      ],
      "cand-1"
    )
    expect(active?.id).toBe("b")
  })
})

describe("buildActiveInterviewIdByCandidate", () => {
  it("maps each candidate to their active interview id", () => {
    const map = buildActiveInterviewIdByCandidate([
      interviewRef({
        id: "i1",
        status: "Scheduled",
        candidateProfileId: "a",
      }),
      interviewRef({
        id: "i2",
        status: "Cancelled",
        candidateProfileId: "b",
      }),
    ])
    expect(map.get("a")).toBe("i1")
    expect(map.has("b")).toBe(false)
  })
})

describe("resolveInterviewKanbanCardControls", () => {
  const base = {
    isInterviewStage: true,
    readOnly: false,
    interviewsLoadState: "ready" as const,
    candidateProfileId: "cand-1",
    applicationId: "app-1",
  }

  it("shows schedule without status select when there is no active interview", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        activeInterviewId: null,
        interviewDone: false,
        hasInterviewFeedback: false,
      })
    ).toMatchObject({
      showScheduleInterview: true,
      showManageInterview: false,
      showInterviewFeedback: false,
      useGuidedInterviewActions: true,
      showStatusSelect: false,
      isStatusSelectLockedByInterview: false,
    })
  })

  it("shows manage without status select when interview is not done", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        activeInterviewId: "int-1",
        interviewDone: false,
        hasInterviewFeedback: false,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: true,
      showInterviewFeedback: false,
      showStatusSelect: false,
    })
  })

  it("shows manage and feedback without status select when interview is done", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        activeInterviewId: "int-1",
        interviewDone: true,
        hasInterviewFeedback: false,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: true,
      showInterviewFeedback: true,
      showStatusSelect: false,
    })
  })

  it("shows manage, feedback, and status select after feedback exists", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        activeInterviewId: "int-1",
        interviewDone: true,
        hasInterviewFeedback: true,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: true,
      showInterviewFeedback: true,
      showStatusSelect: true,
      isStatusSelectLockedByInterview: false,
    })
  })

  it("falls back to the locked status select while interviews are loading", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        interviewsLoadState: "loading",
        activeInterviewId: null,
        interviewDone: false,
        hasInterviewFeedback: false,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: false,
      useGuidedInterviewActions: false,
      showStatusSelect: true,
      isStatusSelectLockedByInterview: true,
    })
  })

  it("falls back when the interviews list failed", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        interviewsLoadState: "error",
        interviewDone: true,
        hasInterviewFeedback: false,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: false,
      showInterviewFeedback: true,
      useGuidedInterviewActions: false,
      showStatusSelect: true,
      isStatusSelectLockedByInterview: false,
    })
  })

  it("falls back without schedule when the applicant has no candidateProfileId", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        candidateProfileId: "  ",
        activeInterviewId: null,
        interviewDone: false,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: false,
      useGuidedInterviewActions: false,
      showStatusSelect: true,
      isStatusSelectLockedByInterview: true,
    })
  })

  it("hides interview actions on a read-only vacancy", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        readOnly: true,
        activeInterviewId: "int-1",
        interviewDone: true,
        hasInterviewFeedback: true,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: false,
      showInterviewFeedback: false,
      showStatusSelect: true,
    })
  })

  it("does not guide interview actions on other stages", () => {
    expect(
      resolveInterviewKanbanCardControls({
        ...base,
        isInterviewStage: false,
        activeInterviewId: "int-1",
        interviewDone: true,
        hasInterviewFeedback: true,
      })
    ).toMatchObject({
      showScheduleInterview: false,
      showManageInterview: false,
      showInterviewFeedback: false,
      useGuidedInterviewActions: false,
      showStatusSelect: true,
    })
  })
})
