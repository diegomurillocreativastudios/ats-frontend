import { beforeEach, describe, expect, it, vi } from "vitest"

import type {
  EvaluationDashboardDto,
  EvaluationDashboardPageDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import {
  createDefaultEvaluationOverviewFilters,
  fetchAllEvaluationDashboardPages,
} from "@/lib/rrhh/evaluation-overview"

vi.mock("@/lib/api/recruiter-evaluation-dashboard", () => ({
  fetchEvaluationDashboardPage: vi.fn(),
}))

import { fetchEvaluationDashboardPage } from "@/lib/api/recruiter-evaluation-dashboard"

function makeItem(id: string): EvaluationDashboardDto {
  return {
    applicationId: id,
    vacancyId: "v1",
    vacancyTitle: "Role",
    candidateProfileId: `prof-${id}`,
    candidateName: `Candidate ${id}`,
    generatedAtUtc: "2026-01-01T00:00:00Z",
    overallPercent: 80,
    axes: [],
    tests: [],
    psychometricTraits: [],
    ranking: {
      initialPosition: 1,
      initialRankedCount: 1,
      finalPosition: 1,
      finalRankedCount: 1,
      positionChange: 0,
    },
    report: {
      strongestAxisKey: null,
      weakestAxisKey: null,
      missingAxisKeys: [],
      positionChange: null,
      testsTotal: 0,
      testsCompleted: 0,
      testsPassed: 0,
      testsFailed: 0,
      testsPendingReview: 0,
      aiSummaries: [],
      highlights: [],
    },
  }
}

function makePage(
  items: EvaluationDashboardDto[],
  page: number,
  totalCount: number,
  pageSize = 100,
): EvaluationDashboardPageDto {
  return {
    generatedAtUtc: "2026-01-01T00:00:00Z",
    items,
    page,
    pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    aggregates: {
      overallAveragePercent: 80,
      axisAverages: [],
      distribution: [],
      rankingChange: {
        improved: 0,
        declined: 0,
        unchanged: 0,
        unranked: 0,
      },
      highlightCounts: {},
      tests: {
        assigned: 0,
        completed: 0,
        passed: 0,
        failed: 0,
        pendingReview: 0,
      },
      byVacancy: [],
      correlation: null,
    },
  }
}

describe("fetchAllEvaluationDashboardPages", () => {
  beforeEach(() => {
    vi.mocked(fetchEvaluationDashboardPage).mockReset()
  })

  it("merges every page of the filtered set at pageSize 100", async () => {
    const page1 = makePage(
      Array.from({ length: 100 }, (_, i) => makeItem(`a${i}`)),
      1,
      150,
    )
    const page2 = makePage(
      Array.from({ length: 50 }, (_, i) => makeItem(`b${i}`)),
      2,
      150,
    )
    vi.mocked(fetchEvaluationDashboardPage)
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2)

    const filters = {
      ...createDefaultEvaluationOverviewFilters(),
      page: 3,
      pageSize: 10,
      search: "java",
    }

    const result = await fetchAllEvaluationDashboardPages(filters)

    expect(result.items).toHaveLength(150)
    expect(result.items[0]?.applicationId).toBe("a0")
    expect(result.items[149]?.applicationId).toBe("b49")
    expect(result.aggregates).toBe(page1.aggregates)
    expect(result.totalCount).toBe(150)

    const firstQuery = vi.mocked(fetchEvaluationDashboardPage).mock.calls[0]?.[0] ?? ""
    const secondQuery = vi.mocked(fetchEvaluationDashboardPage).mock.calls[1]?.[0] ?? ""
    expect(firstQuery).toContain("page=1")
    expect(firstQuery).toContain("pageSize=100")
    expect(firstQuery).toContain("search=java")
    expect(secondQuery).toContain("page=2")
    expect(secondQuery).toContain("pageSize=100")
    expect(vi.mocked(fetchEvaluationDashboardPage)).toHaveBeenCalledTimes(2)
  })

  it("propagates a fetch failure so the caller can abort the PDF", async () => {
    vi.mocked(fetchEvaluationDashboardPage).mockRejectedValueOnce(
      new Error("network"),
    )

    await expect(
      fetchAllEvaluationDashboardPages(createDefaultEvaluationOverviewFilters()),
    ).rejects.toThrow("network")
  })
})
