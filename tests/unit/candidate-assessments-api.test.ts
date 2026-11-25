import { describe, expect, it, vi, beforeEach } from "vitest"

import {
  getCandidateAssessmentErrorCode,
  listMyAssessmentAssignments,
  normalizeCandidateAssessmentAssignmentDetail,
  normalizeCandidateAssessmentAssignmentList,
  normalizeCandidateAssessmentSession,
  normalizeCandidateAssessmentTakePayload,
  normalizeCandidateSafeQuestion,
  submitMyAssessmentSession,
} from "@/lib/api/candidate-assessments"
import {
  canStartOrContinue,
  groupAssignmentsByVacancy,
  type CandidateAssessmentAssignmentSummary,
} from "@/lib/candidato/candidate-assessments"
import { apiClient } from "@/lib/api"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}))

const getMock = apiClient.get as ReturnType<typeof vi.fn>
const postMock = apiClient.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  getMock.mockReset()
  postMock.mockReset()
})

const summaryFixture = {
  id: "asg-1",
  vacancyId: "vac-1",
  vacancyTitle: "Analista",
  testTitle: "Razonamiento",
  versionNumber: 2,
  status: "Pending",
  expiresAt: "2026-12-01T00:00:00.000Z",
  allowedAttempts: 1,
  attemptsUsed: 0,
}

describe("normalizeCandidateAssessmentAssignmentList", () => {
  it("accepts items wrapper and bare array", () => {
    expect(
      normalizeCandidateAssessmentAssignmentList({ items: [summaryFixture] }),
    ).toHaveLength(1)
    expect(
      normalizeCandidateAssessmentAssignmentList([summaryFixture]),
    ).toHaveLength(1)
    expect(
      normalizeCandidateAssessmentAssignmentList({ Items: [summaryFixture] }),
    ).toHaveLength(1)
  })
})

describe("normalizeCandidateAssessmentAssignmentDetail", () => {
  it("maps protocol fields", () => {
    const detail = normalizeCandidateAssessmentAssignmentDetail({
      ...summaryFixture,
      instructions: "Lee con calma",
      durationMinutes: 30,
      description: "Desc",
    })
    expect(detail?.instructions).toBe("Lee con calma")
    expect(detail?.durationMinutes).toBe(30)
    expect(detail?.status).toBe("pending")
  })
})

describe("normalizeCandidateSafeQuestion", () => {
  it("keeps options and drops answer keys", () => {
    const question = normalizeCandidateSafeQuestion({
      id: "q1",
      kind: "single_choice",
      prompt: "¿2+2?",
      options: [
        { id: "a", label: "3" },
        { id: "b", label: "4" },
      ],
      correctOptionId: "b",
      points: 2,
    })
    expect(question).toEqual({
      id: "q1",
      kind: "single_choice",
      prompt: "¿2+2?",
      options: [
        { id: "a", label: "3" },
        { id: "b", label: "4" },
      ],
    })
  })
})

describe("normalizeCandidateAssessmentSession / take", () => {
  it("maps session answers and take payload", () => {
    const session = normalizeCandidateAssessmentSession({
      id: "ses-1",
      assignmentId: "asg-1",
      attemptNumber: 1,
      startedAt: "2026-11-01T10:00:00.000Z",
      deadlineAt: "2026-11-01T10:30:00.000Z",
      status: "InProgress",
      answers: [{ questionId: "q1", value: "b" }],
    })
    expect(session?.status).toBe("in_progress")
    expect(session?.answers).toEqual([{ questionId: "q1", value: "b" }])

    const take = normalizeCandidateAssessmentTakePayload({
      assignment: {
        ...summaryFixture,
        instructions: "Go",
        durationMinutes: 20,
        description: "",
      },
      questions: [
        {
          id: "q1",
          kind: "open",
          prompt: "Explain",
        },
      ],
      session,
    })
    expect(take?.questions).toHaveLength(1)
    expect(take?.session?.id).toBe("ses-1")
  })
})

describe("getCandidateAssessmentErrorCode", () => {
  it("reads body.code and falls back by status", () => {
    expect(
      getCandidateAssessmentErrorCode({
        status: 409,
        body: { code: "AttemptsExhausted" },
      }),
    ).toBe("attempts_exhausted")
    expect(
      getCandidateAssessmentErrorCode({ status: 404, body: {} }),
    ).toBe("not_found")
    expect(
      getCandidateAssessmentErrorCode({ status: 400, body: {} }),
    ).toBe("validation")
  })
})

describe("listMyAssessmentAssignments", () => {
  it("calls API and normalizes", async () => {
    getMock.mockResolvedValue({ items: [summaryFixture] })
    const items = await listMyAssessmentAssignments()
    expect(getMock).toHaveBeenCalledWith(
      "/api/candidate/assessments/assignments",
    )
    expect(items[0]?.status).toBe("pending")
  })
})

describe("submitMyAssessmentSession", () => {
  it("treats a 200 with empty body as success", async () => {
    postMock.mockResolvedValue({})
    await expect(submitMyAssessmentSession("ses-1")).resolves.toBeNull()
    expect(postMock).toHaveBeenCalledWith(
      "/api/candidate/assessments/sessions/ses-1/submit",
      {},
    )
  })

  it("normalizes a wrapped session body when present", async () => {
    postMock.mockResolvedValue({
      session: {
        id: "ses-1",
        assignmentId: "asg-1",
        attemptNumber: 1,
        startedAt: "2026-11-01T10:00:00.000Z",
        deadlineAt: "2026-11-01T10:30:00.000Z",
        status: "Submitted",
        answers: [],
      },
    })
    const session = await submitMyAssessmentSession("ses-1")
    expect(session?.status).toBe("submitted")
  })
})

describe("groupAssignmentsByVacancy / canStartOrContinue", () => {
  it("groups preserving first-seen vacancy order", () => {
    const rows: CandidateAssessmentAssignmentSummary[] = [
      {
        id: "1",
        vacancyId: "a",
        vacancyTitle: "A",
        testTitle: "T1",
        versionNumber: 1,
        status: "pending",
        expiresAt: "2026-12-01T00:00:00.000Z",
        allowedAttempts: 1,
        attemptsUsed: 0,
      },
      {
        id: "2",
        vacancyId: "b",
        vacancyTitle: "B",
        testTitle: "T2",
        versionNumber: 1,
        status: "in_progress",
        expiresAt: "2026-12-01T00:00:00.000Z",
        allowedAttempts: 1,
        attemptsUsed: 1,
      },
      {
        id: "3",
        vacancyId: "a",
        vacancyTitle: "A",
        testTitle: "T3",
        versionNumber: 1,
        status: "completed",
        expiresAt: "2026-12-01T00:00:00.000Z",
        allowedAttempts: 1,
        attemptsUsed: 1,
      },
    ]
    const groups = groupAssignmentsByVacancy(rows)
    expect(groups.map((g) => g.vacancyId)).toEqual(["a", "b"])
    expect(groups[0]?.assignments.map((r) => r.id)).toEqual(["1", "3"])
  })

  it("allows start only for pending and in_progress", () => {
    expect(canStartOrContinue("pending")).toBe(true)
    expect(canStartOrContinue("in_progress")).toBe(true)
    expect(canStartOrContinue("completed")).toBe(false)
    expect(canStartOrContinue("expired")).toBe(false)
  })
})
