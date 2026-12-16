import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  createAssessmentAssignments,
  getAssessmentAssignmentApiErrorCode,
  getAssessmentAssignmentBatchFailures,
  getEligibleCandidates,
  listAllAssessmentAssignmentsForVacancy,
  listAssessmentAssignments,
  normalizeAssessmentAssignmentRow,
  normalizeAssessmentEligibleCandidatesResponse,
  normalizeCreateAssessmentAssignmentsResult,
  resolveAssessmentAssignmentErrorMessage,
} from "@/lib/api/recruiter-assessments-assignments"
import { apiClient } from "@/lib/api"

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

const getMock = apiClient.get as ReturnType<typeof vi.fn>
const getWithHeadersMock = apiClient.getWithHeaders as ReturnType<typeof vi.fn>
const postMock = apiClient.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  getMock.mockReset()
  getWithHeadersMock.mockReset()
  postMock.mockReset()
})

describe("normalizeAssessmentEligibleCandidatesResponse", () => {
  it("maps candidates and sorts eligible first", () => {
    const result = normalizeAssessmentEligibleCandidatesResponse({
      linkId: "link-1",
      vacancyId: "vac-1",
      vacancyTitle: "Analista",
      testVersionId: "ver-1",
      testTitle: "Razonamiento lógico",
      versionNumber: 1,
      candidates: [
        {
          applicationId: "app-maria",
          candidateProfileId: "cand-maria",
          fullName: "María López",
          email: "maria@example.com",
          stageId: "stage-eval",
          stageName: "Evaluación",
          isEligible: false,
          reason: "DuplicateAssignment",
        },
        {
          applicationId: "app-sofia",
          candidateProfileId: "cand-sofia",
          fullName: "Sofía Ruiz",
          Email: "sofia@example.com",
          stageId: "stage-eval",
          stageName: "Evaluación",
          isEligible: true,
          reason: null,
        },
      ],
    })

    expect(result?.candidates).toHaveLength(2)
    expect(result?.candidates[0]?.applicationId).toBe("app-sofia")
    expect(result?.candidates[0]?.email).toBe("sofia@example.com")
    expect(result?.candidates[1]?.reason).toBe("duplicate_assignment")
  })
})

describe("normalizeAssessmentAssignmentRow", () => {
  it("maps completed, testTitle and versionNumber from the API", () => {
    const row = normalizeAssessmentAssignmentRow({
      id: "asg-1",
      applicationId: "app-sofia",
      testVersionId: "ver-1",
      status: "Completed",
      assignedAtUtc: "2026-10-13T18:00:00.000Z",
      expiresAtUtc: "2026-10-27T18:00:00.000Z",
      allowedAttempts: 1,
      completed: true,
      testTitle: "Razonamiento lógico",
      versionNumber: 2,
    })
    expect(row).toMatchObject({
      completed: true,
      testTitle: "Razonamiento lógico",
      versionNumber: 2,
      status: "completed",
    })
  })

  it("derives completed from status when the flag is absent", () => {
    const pending = normalizeAssessmentAssignmentRow({
      id: "asg-2",
      applicationId: "app-sofia",
      testVersionId: "ver-1",
      status: "Pending",
      assignedAtUtc: "2026-10-13T18:00:00.000Z",
      expiresAtUtc: "2026-10-27T18:00:00.000Z",
      allowedAttempts: 1,
    })
    expect(pending?.completed).toBe(false)
    const done = normalizeAssessmentAssignmentRow({
      id: "asg-3",
      applicationId: "app-sofia",
      testVersionId: "ver-1",
      status: "Completed",
      assignedAtUtc: "2026-10-13T18:00:00.000Z",
      expiresAtUtc: "2026-10-27T18:00:00.000Z",
      allowedAttempts: 1,
    })
    expect(done?.completed).toBe(true)
  })
})

describe("normalizeCreateAssessmentAssignmentsResult", () => {
  it("maps assignment rows from AssignedAtUtc", () => {
    const result = normalizeCreateAssessmentAssignmentsResult({
      assignments: [
        {
          id: "asg-1",
          applicationId: "app-sofia",
          testVersionId: "ver-1",
          status: "Pending",
          assignedAtUtc: "2026-10-13T18:00:00.000Z",
          expiresAtUtc: "2026-10-27T18:00:00.000Z",
          allowedAttempts: 1,
        },
      ],
    })
    expect(result?.assignments).toHaveLength(1)
    expect(result?.assignments[0]).toMatchObject({
      id: "asg-1",
      status: "pending",
      assignedAt: "2026-10-13T18:00:00.000Z",
      completed: false,
    })
  })
})

describe("assignment error helpers", () => {
  it("reads machine codes and batch failures", () => {
    const error = {
      status: 422,
      body: {
        code: "AssignmentBatchRejected",
        failures: [
          { applicationId: "app-maria", reason: "duplicate_assignment" },
        ],
      },
    }
    expect(getAssessmentAssignmentApiErrorCode(error)).toBe(
      "assignment_batch_rejected",
    )
    expect(getAssessmentAssignmentBatchFailures(error)).toEqual([
      { applicationId: "app-maria", reason: "duplicate_assignment" },
    ])
    expect(
      resolveAssessmentAssignmentErrorMessage(error, (key) => key),
    ).toBe("errors.assignment_batch_rejected")
  })
})

describe("assessment assignments API calls", () => {
  it("loads eligible candidates by linkId", async () => {
    getMock.mockResolvedValueOnce({
      linkId: "link-1",
      vacancyId: "vac-1",
      vacancyTitle: "Analista",
      testVersionId: "ver-1",
      testTitle: "Razonamiento lógico",
      versionNumber: 1,
      candidates: [],
    })
    const result = await getEligibleCandidates("link-1")
    expect(getMock).toHaveBeenCalledWith(
      "/api/recruiter/assessments/links/link-1/eligible-candidates",
    )
    expect(result.linkId).toBe("link-1")
  })

  it("creates assignments with linkId body", async () => {
    postMock.mockResolvedValueOnce({
      assignments: [
        {
          id: "asg-1",
          applicationId: "app-sofia",
          testVersionId: "ver-1",
          status: "Pending",
          assignedAtUtc: "2026-10-13T18:00:00.000Z",
          expiresAtUtc: "2026-10-27T18:00:00.000Z",
          allowedAttempts: 2,
        },
      ],
    })
    const result = await createAssessmentAssignments({
      linkId: "link-1",
      applicationIds: ["app-sofia"],
      expiresAtUtc: "2026-10-27T18:00:00.000Z",
      allowedAttempts: 2,
    })
    expect(postMock).toHaveBeenCalledWith(
      "/api/recruiter/assessments/assignments",
      {
        linkId: "link-1",
        applicationIds: ["app-sofia"],
        expiresAtUtc: "2026-10-27T18:00:00.000Z",
        allowedAttempts: 2,
      },
    )
    expect(result.assignments[0]?.id).toBe("asg-1")
  })

  it("lists assignments with filters and paging", async () => {
    getWithHeadersMock.mockResolvedValueOnce({
      data: [
        {
          id: "asg-1",
          applicationId: "app-sofia",
          testVersionId: "ver-1",
          status: "Pending",
          assignedAtUtc: "2026-10-13T18:00:00.000Z",
          expiresAtUtc: "2026-10-27T18:00:00.000Z",
          allowedAttempts: 1,
        },
      ],
      headers: new Headers({
        "X-Page": "1",
        "X-Page-Size": "20",
        "X-Total-Count": "1",
      }),
    })
    const page = await listAssessmentAssignments({
      vacancyId: "vac-1",
      status: "pending",
      pageSize: 20,
    })
    expect(getWithHeadersMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/recruiter/assessments/assignments?"),
    )
    const called = String(getWithHeadersMock.mock.calls[0]?.[0] ?? "")
    expect(called).toContain("vacancyId=vac-1")
    expect(called).toContain("status=Pending")
    expect(called).toContain("pageSize=20")
    expect(page.items).toHaveLength(1)
    expect(page.totalCount).toBe(1)
  })

  it("lists all assignments for a vacancy across pages", async () => {
    getWithHeadersMock.mockResolvedValueOnce({
      data: [
        {
          id: "asg-1",
          applicationId: "app-sofia",
          testVersionId: "ver-1",
          status: "Completed",
          assignedAtUtc: "2026-10-13T18:00:00.000Z",
          expiresAtUtc: "2026-10-27T18:00:00.000Z",
          allowedAttempts: 1,
          completed: true,
          testTitle: "Eval",
          versionNumber: 1,
        },
      ],
      headers: new Headers({
        "X-Page": "1",
        "X-Page-Size": "100",
        "X-Total-Count": "1",
      }),
    })
    const rows = await listAllAssessmentAssignmentsForVacancy("vac-1")
    expect(getWithHeadersMock).toHaveBeenCalledWith(
      expect.stringContaining("vacancyId=vac-1"),
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]?.completed).toBe(true)
  })
})
