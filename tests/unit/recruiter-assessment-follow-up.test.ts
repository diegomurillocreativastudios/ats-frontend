import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  fetchAssessmentFollowUp,
  normalizeAssessmentFollowUpDetail,
} from "@/lib/api/recruiter-assessment-follow-up"
import { apiClient } from "@/lib/api"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
    getWithHeaders: vi.fn(),
    post: vi.fn(),
  },
}))

const getMock = apiClient.get as ReturnType<typeof vi.fn>

beforeEach(() => {
  getMock.mockReset()
})

describe("normalizeAssessmentFollowUpDetail", () => {
  it("maps a completed payload with questions", () => {
    const detail = normalizeAssessmentFollowUpDetail({
      applicationId: "app-1",
      outcome: "Completed",
      assignment: {
        id: "asg-1",
        status: "Completed",
        testTitle: "Eval técnica",
        versionNumber: 2,
        assignedAt: "2026-11-01T15:00:00.000Z",
        expiresAt: "2026-11-15T15:00:00.000Z",
        submittedAt: "2026-11-04T18:20:00.000Z",
      },
      score: 51,
      maxScore: 100,
      questions: [
        {
          id: "q1",
          order: 1,
          prompt: "Pregunta 1",
          kind: "single_choice",
          selectedAnswer: "A",
          correctAnswer: "A",
          verdict: "Correct",
          pointsAwarded: 10,
          points: 10,
        },
      ],
    })
    expect(detail?.outcome).toBe("completed")
    expect(detail?.score).toBe(51)
    expect(detail?.questions).toHaveLength(1)
    expect(detail?.questions[0]?.verdict).toBe("correct")
  })

  it("clears questions and scores when not completed", () => {
    const detail = normalizeAssessmentFollowUpDetail({
      applicationId: "app-2",
      outcome: "not_started",
      assignment: {
        id: "asg-2",
        status: "Pending",
        testTitle: "Eval técnica",
        versionNumber: 1,
        assignedAt: "2026-11-01T15:00:00.000Z",
        expiresAt: "2026-11-15T15:00:00.000Z",
      },
      score: 10,
      maxScore: 100,
      questions: [
        {
          id: "q1",
          order: 1,
          prompt: "Secret",
          selectedAnswer: "x",
          correctAnswer: "y",
          verdict: "incorrect",
        },
      ],
    })
    expect(detail?.outcome).toBe("not_started")
    expect(detail?.score).toBeNull()
    expect(detail?.maxScore).toBeNull()
    expect(detail?.questions).toEqual([])
  })
})

describe("fetchAssessmentFollowUp", () => {
  it("GETs the follow-up path and normalizes", async () => {
    getMock.mockResolvedValueOnce({
      applicationId: "app-3",
      outcome: "not_assigned",
      assignment: null,
      score: null,
      maxScore: null,
      questions: [],
    })
    const detail = await fetchAssessmentFollowUp("app-3")
    expect(getMock).toHaveBeenCalledWith(
      "/api/recruiter/applications/app-3/assessment-follow-up",
    )
    expect(detail.outcome).toBe("not_assigned")
    expect(detail.assignment).toBeNull()
  })
})
