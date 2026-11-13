import { beforeEach, describe, expect, it, vi } from "vitest"

import { apiClient } from "@/lib/api"
import {
  cancelAssessmentAssignment,
  extendAssessmentAssignment,
  getAssessmentTrackingApiErrorCode,
  listAllAssessmentTrackingAssignments,
  normalizeAssessmentTrackingAssignment,
  remindAssessmentAssignment,
  resolveAssessmentTrackingErrorMessage,
  retryAssessmentAssignment,
} from "@/lib/api/recruiter-assessments-tracking"
import { toTrackingListRow } from "@/lib/pruebas/tracking"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
    getWithHeaders: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}))

const getWithHeadersMock = apiClient.getWithHeaders as ReturnType<typeof vi.fn>
const postMock = apiClient.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  getWithHeadersMock.mockReset()
  postMock.mockReset()
})

const sampleRaw = {
  id: "asg-1",
  applicationId: "app-1",
  vacancyId: "vac-1",
  vacancyTitle: "Analista",
  candidateProfileId: "cand-1",
  candidateName: "Carlos Pérez",
  candidateEmail: "carlos@example.com",
  testVersionId: "ver-1",
  testTitle: "Razonamiento lógico",
  versionNumber: 2,
  status: "Expired",
  assignedAt: "2026-10-01T12:00:00.000Z",
  expiresAt: "2026-10-10T12:00:00.000Z",
  allowedAttempts: 1,
  attemptsUsed: 1,
  gradingStatus: null,
  applicationClosed: false,
  events: [
    { type: "created", at: "2026-10-01T12:00:00.000Z" },
    { Type: "reminded", At: "2026-10-05T12:00:00.000Z" },
  ],
}

describe("normalizeAssessmentTrackingAssignment", () => {
  it("maps enriched row, snake status, and event kinds", () => {
    const row = normalizeAssessmentTrackingAssignment(sampleRaw)
    expect(row).toMatchObject({
      id: "asg-1",
      status: "expired",
      candidateName: "Carlos Pérez",
      vacancyTitle: "Analista",
      attemptsUsed: 1,
      applicationClosed: false,
    })
    expect(row?.events).toEqual([
      { type: "created", at: "2026-10-01T12:00:00.000Z", actorUserId: null },
      {
        type: "reminded",
        at: "2026-10-05T12:00:00.000Z",
        actorUserId: null,
      },
    ])
  })

  it("maps unknown event types to unknown", () => {
    const row = normalizeAssessmentTrackingAssignment({
      ...sampleRaw,
      events: [{ type: "AssignmentReminded", at: "2026-10-05T12:00:00.000Z" }],
    })
    expect(row?.events[0]?.type).toBe("unknown")
  })

  it("maps gradingStatus only when completed", () => {
    const completed = normalizeAssessmentTrackingAssignment({
      ...sampleRaw,
      status: "completed",
      gradingStatus: "PendingReview",
    })
    expect(completed?.gradingStatus).toBe("pending_review")

    const pending = normalizeAssessmentTrackingAssignment({
      ...sampleRaw,
      status: "pending",
      gradingStatus: "pending_review",
    })
    expect(pending?.gradingStatus).toBeNull()
  })

  it("accepts PascalCase wire aliases", () => {
    const row = normalizeAssessmentTrackingAssignment({
      Id: "asg-2",
      ApplicationId: "app-2",
      VacancyId: "vac-2",
      VacancyTitle: "Diseñador",
      CandidateProfileId: "cand-2",
      CandidateName: "Ana Ruiz",
      CandidateEmail: "ana@example.com",
      TestVersionId: "ver-2",
      TestTitle: "UI",
      VersionNumber: 1,
      Status: "InProgress",
      AssignedAtUtc: "2026-10-02T12:00:00.000Z",
      ExpiresAtUtc: "2026-10-20T12:00:00.000Z",
      AllowedAttempts: 2,
      AttemptsUsed: 0,
      ApplicationClosed: true,
      Events: [],
    })
    expect(row).toMatchObject({
      id: "asg-2",
      status: "in_progress",
      applicationClosed: true,
      expiresAt: "2026-10-20T12:00:00.000Z",
    })
  })
})

describe("toTrackingListRow", () => {
  it("synthesizes assignment, actions, and event ids", () => {
    const dto = normalizeAssessmentTrackingAssignment(sampleRaw)
    expect(dto).not.toBeNull()
    const row = toTrackingListRow(dto!)
    expect(row.assignment.id).toBe("asg-1")
    expect(row.versionLabel).toBe("Razonamiento lógico · v2")
    expect(row.actions).toEqual(["remind", "extend", "retry"])
    expect(row.events[0]?.id).toBe(
      "asg-1:created:2026-10-01T12:00:00.000Z:0",
    )
  })

  it("maps applicationClosed to final banner reason", () => {
    const dto = normalizeAssessmentTrackingAssignment({
      ...sampleRaw,
      status: "pending",
      applicationClosed: true,
      attemptsUsed: 0,
    })
    const row = toTrackingListRow(dto!)
    expect(row.isApplicationClosed).toBe(true)
    expect(row.applicationClosedReason).toBe("final")
    expect(row.actions).toEqual(["cancel"])
  })
})

describe("list and mutation clients", () => {
  it("lists via exhaust paging on /tracking", async () => {
    getWithHeadersMock.mockResolvedValueOnce({
      data: { assignments: [sampleRaw], totalCount: 1, page: 1, pageSize: 100 },
      headers: new Headers({ "X-Total-Count": "1" }),
    })

    const rows = await listAllAssessmentTrackingAssignments({
      status: "expired",
    })
    expect(rows).toHaveLength(1)
    expect(getWithHeadersMock).toHaveBeenCalledWith(
      expect.stringContaining(
        "/api/recruiter/assessments/assignments/tracking?",
      ),
    )
    expect(getWithHeadersMock.mock.calls[0]?.[0]).toContain("status=expired")
    expect(getWithHeadersMock.mock.calls[0]?.[0]).toContain("page=1")
  })

  it("posts remind/cancel/extend/retry and normalizes response", async () => {
    postMock.mockResolvedValue({
      ...sampleRaw,
      status: "pending",
      allowedAttempts: 2,
    })

    await remindAssessmentAssignment("asg-1")
    expect(postMock).toHaveBeenLastCalledWith(
      "/api/recruiter/assessments/assignments/asg-1/remind",
      undefined,
    )

    await cancelAssessmentAssignment("asg-1")
    expect(postMock).toHaveBeenLastCalledWith(
      "/api/recruiter/assessments/assignments/asg-1/cancel",
      undefined,
    )

    await extendAssessmentAssignment("asg-1", "2026-11-01T18:00:00.000Z")
    expect(postMock).toHaveBeenLastCalledWith(
      "/api/recruiter/assessments/assignments/asg-1/extend",
      { expiresAt: "2026-11-01T18:00:00.000Z" },
    )

    const retried = await retryAssessmentAssignment("asg-1")
    expect(postMock).toHaveBeenLastCalledWith(
      "/api/recruiter/assessments/assignments/asg-1/retry",
      undefined,
    )
    expect(retried.status).toBe("pending")
    expect(retried.allowedAttempts).toBe(2)
  })
})

describe("tracking error helpers", () => {
  it("reads code from body and maps to i18n", () => {
    const error = {
      status: 400,
      body: { code: "ApplicationClosed", message: "closed" },
    }
    expect(getAssessmentTrackingApiErrorCode(error)).toBe("application_closed")
    expect(
      resolveAssessmentTrackingErrorMessage(error, (key) => `t:${key}`),
    ).toBe("t:errors.application_closed")
  })

  it("falls back to body message then generic", () => {
    expect(
      resolveAssessmentTrackingErrorMessage(
        { status: 500, body: { message: "Boom" } },
        (key) => `t:${key}`,
      ),
    ).toBe("Boom")
  })
})
