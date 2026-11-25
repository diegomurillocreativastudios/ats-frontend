import { beforeEach, describe, expect, it, vi } from "vitest"

import { apiClient } from "@/lib/api"
import {
  buildResultsComparisonPath,
  fetchAssignmentResult,
  fetchResultsComparison,
  isResultsComparisonQueryReady,
  normalizeAssignmentResult,
  normalizeResultsComparison,
  resolveResultsComparisonErrorMessage,
  reviewOpenAnswer,
} from "@/lib/api/recruiter-assessments-results"
import {
  chartHeightForBars,
  fractionToPercent,
  paginateComparisonItems,
  parseTopValue,
  sortComparisonItems,
  vacancyOptionsFromLinks,
  versionOptionsForVacancy,
} from "@/lib/pruebas/results-comparison"
import type { AssessmentLinkRow } from "@/lib/api/recruiter-assessments-links"

vi.mock("@/lib/api", () => ({
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

const getMock = apiClient.get as ReturnType<typeof vi.fn>
const postMock = apiClient.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  getMock.mockReset()
  postMock.mockReset()
})

const item = (over: Record<string, unknown> = {}) => ({
  candidateProfileId: "c1",
  applicationId: "app1",
  assignmentId: "as1",
  sessionId: "s1",
  candidateName: "Ana Perez",
  bestScorePercent: 92,
  rawScore: 46,
  maxScore: 50,
  attempts: 2,
  versionNumber: 2,
  provisional: false,
  status: "scored",
  bestSubmittedAt: "2026-11-12T15:04:05Z",
  ...over,
})

describe("buildResultsComparisonPath", () => {
  it("repeats candidateIds in manual mode and omits top/page/pageSize", () => {
    const path = buildResultsComparisonPath({
      vacancyId: "V",
      testId: "T",
      testVersionId: "VER",
      mode: "manual",
      candidateIds: ["a", "b"],
      top: 10,
      orderBy: "score_desc",
    })
    expect(path).toBe(
      "/api/recruiter/assessments/results?vacancyId=V&testId=T&testVersionId=VER&mode=manual&candidateIds=a&candidateIds=b&orderBy=score_desc",
    )
    expect(path).not.toContain("pageSize")
    expect(path).not.toContain("top=")
  })

  it("sends top only in top mode and nothing extra in all mode", () => {
    expect(
      buildResultsComparisonPath({
        vacancyId: "V",
        testId: "T",
        mode: "top",
        top: 20.9,
        orderBy: "name_asc",
      }),
    ).toContain("mode=top&top=20&orderBy=name_asc")
    const all = buildResultsComparisonPath({
      vacancyId: "V",
      testId: "T",
      mode: "all",
      candidateIds: ["a"],
      top: 5,
      search: "  per ",
    })
    expect(all).toContain("mode=all")
    expect(all).toContain("search=per")
    expect(all).not.toContain("candidateIds")
    expect(all).not.toContain("top=")
  })
})

describe("isResultsComparisonQueryReady", () => {
  it("requires candidates in manual mode and N >= 1 in top mode", () => {
    const base = { vacancyId: "V", testId: "T" }
    expect(isResultsComparisonQueryReady(null)).toBe(false)
    expect(
      isResultsComparisonQueryReady({ ...base, mode: "manual", candidateIds: [] }),
    ).toBe(false)
    expect(
      isResultsComparisonQueryReady({ ...base, mode: "manual", candidateIds: ["a"] }),
    ).toBe(true)
    expect(isResultsComparisonQueryReady({ ...base, mode: "top", top: 0 })).toBe(false)
    expect(isResultsComparisonQueryReady({ ...base, mode: "top", top: null })).toBe(false)
    expect(isResultsComparisonQueryReady({ ...base, mode: "top", top: 10 })).toBe(true)
    expect(isResultsComparisonQueryReady({ ...base, mode: "all" })).toBe(true)
  })
})

describe("normalizeResultsComparison", () => {
  it("keeps null average/best for an empty set", () => {
    const result = normalizeResultsComparison({
      testVersionId: "ver",
      versionNumber: 2,
      summary: { count: 0, averagePercent: null, bestPercent: null, pendingReview: 0 },
      totalCount: 0,
      truncated: false,
      otherVersionCount: 3,
      items: [],
    })
    expect(result?.summary.averagePercent).toBeNull()
    expect(result?.summary.bestPercent).toBeNull()
    expect(result?.otherVersionCount).toBe(3)
    expect(result?.items).toEqual([])
  })

  it("maps items as-is, preserving backend order and percentages", () => {
    const result = normalizeResultsComparison({
      testVersionId: "ver",
      versionNumber: 2,
      summary: { count: 2, averagePercent: 74, bestPercent: 92, pendingReview: 1 },
      totalCount: 230,
      truncated: true,
      otherVersionCount: 0,
      items: [
        item(),
        item({ candidateProfileId: "c2", bestScorePercent: 40, provisional: true, status: "pending_review" }),
      ],
    })
    expect(result?.truncated).toBe(true)
    expect(result?.totalCount).toBe(230)
    expect(result?.items.map((i) => i.bestScorePercent)).toEqual([92, 40])
    expect(result?.items[1].provisional).toBe(true)
    expect(result?.items[1].status).toBe("pending_review")
  })

  it("drops malformed items and returns null for a non-object", () => {
    expect(normalizeResultsComparison("x")).toBeNull()
    const result = normalizeResultsComparison({ items: [item(), { foo: 1 }] })
    expect(result?.items).toHaveLength(1)
  })
})

describe("fetchResultsComparison", () => {
  it("calls the results endpoint", async () => {
    getMock.mockResolvedValue({ items: [item()], summary: {} })
    const result = await fetchResultsComparison({
      vacancyId: "V",
      testId: "T",
      mode: "all",
    })
    expect(getMock).toHaveBeenCalledWith(
      "/api/recruiter/assessments/results?vacancyId=V&testId=T&mode=all",
    )
    expect(result.items).toHaveLength(1)
  })
})

describe("assignment result", () => {
  const rawResult = {
    assignmentId: "as1",
    sessions: [
      {
        sessionId: "s1",
        attemptNumber: 1,
        scoringStatus: "PendingManualReview",
        rawScore: 20,
        maxScore: 50,
        normalizedScore: 0.4,
        openAnswers: [
          { answerId: "a1", prompt: "Explique", text: "…", maxPoints: 5, manualPoints: null, reviewed: false },
        ],
      },
      { sessionId: "s2", attemptNumber: 2, scoringStatus: "Scored", normalizedScore: 0.92 },
    ],
  }

  it("normalizes PascalCase scoring status and keeps 0-1 fractions", () => {
    const result = normalizeAssignmentResult(rawResult)
    expect(result?.sessions[0].scoringStatus).toBe("pending_review")
    expect(result?.sessions[1].scoringStatus).toBe("scored")
    expect(result?.sessions[0].openAnswers[0]).toMatchObject({
      answerId: "a1",
      maxPoints: 5,
      manualPoints: null,
      reviewed: false,
    })
    expect(result?.sessions[1].openAnswers).toEqual([])
    expect(fractionToPercent(result?.sessions[1].normalizedScore ?? null)).toBe(92)
    expect(fractionToPercent(null)).toBeNull()
  })

  it("loads /result and posts the review with manualPoints", async () => {
    getMock.mockResolvedValue(rawResult)
    await fetchAssignmentResult("as 1")
    expect(getMock).toHaveBeenCalledWith(
      "/api/recruiter/assessments/assignments/as%201/result",
    )
    postMock.mockResolvedValue(rawResult)
    const updated = await reviewOpenAnswer("a1", 3.5)
    expect(postMock).toHaveBeenCalledWith(
      "/api/recruiter/assessments/answers/a1/review",
      { manualPoints: 3.5 },
    )
    expect(updated.assignmentId).toBe("as1")
  })
})

describe("resolveResultsComparisonErrorMessage", () => {
  it("uses body.message for 400/404 and the generic text otherwise", () => {
    expect(
      resolveResultsComparisonErrorMessage(
        Object.assign(new Error("x"), { status: 404, body: { message: "Vacante no encontrada" } }),
        "generic",
      ),
    ).toBe("Vacante no encontrada")
    expect(
      resolveResultsComparisonErrorMessage(
        Object.assign(new Error("x"), { status: 403, body: undefined }),
        "generic",
      ),
    ).toBe("generic")
    expect(
      resolveResultsComparisonErrorMessage(
        Object.assign(new Error("x"), { status: 500, body: { message: "boom" } }),
        "generic",
      ),
    ).toBe("generic")
  })
})

describe("filter cascade helpers", () => {
  const link = (over: Partial<AssessmentLinkRow>): AssessmentLinkRow => ({
    id: "l",
    testVersionId: "v1",
    testId: "t",
    testTitle: "T",
    versionNumber: 1,
    vacancyId: "vac-a",
    vacancyTitle: "Backend",
    companyId: "c",
    companyName: "C",
    active: true,
    linkedAt: "2026-01-01",
    ...over,
  })
  const links = [
    link({ id: "1", testVersionId: "v2", versionNumber: 2 }),
    link({ id: "2", testVersionId: "v1", versionNumber: 1, active: false }),
    link({ id: "3", vacancyId: "vac-b", vacancyTitle: "Analista", testVersionId: "v1", versionNumber: 1 }),
  ]

  it("lists unique vacancies alphabetically", () => {
    expect(vacancyOptionsFromLinks(links).map((v) => v.title)).toEqual([
      "Analista",
      "Backend",
    ])
  })

  it("orders versions newest first so the first is the default", () => {
    expect(versionOptionsForVacancy(links, "vac-a").map((v) => v.versionNumber)).toEqual([2, 1])
    expect(versionOptionsForVacancy(links, null)).toEqual([])
  })
})

describe("table helpers", () => {
  const rows = [
    normalizeResultsComparison({ items: [
      item({ candidateProfileId: "1", candidateName: "Zoe", bestScorePercent: 10, bestSubmittedAt: null }),
      item({ candidateProfileId: "2", candidateName: "Ana", bestScorePercent: 90, bestSubmittedAt: "2026-11-02T00:00:00Z" }),
      item({ candidateProfileId: "3", candidateName: "Bea", bestScorePercent: 50, bestSubmittedAt: "2026-11-10T00:00:00Z" }),
    ] })!.items,
  ][0]

  it("sorts without mutating the input", () => {
    const copy = [...rows]
    expect(sortComparisonItems(rows, "candidateName", "asc").map((r) => r.candidateName)).toEqual(["Ana", "Bea", "Zoe"])
    expect(sortComparisonItems(rows, "bestScorePercent", "desc").map((r) => r.bestScorePercent)).toEqual([90, 50, 10])
    expect(rows).toEqual(copy)
  })

  it("keeps missing dates last in both directions", () => {
    expect(sortComparisonItems(rows, "bestSubmittedAt", "asc").map((r) => r.candidateName)).toEqual(["Ana", "Bea", "Zoe"])
    expect(sortComparisonItems(rows, "bestSubmittedAt", "desc").map((r) => r.candidateName)).toEqual(["Bea", "Ana", "Zoe"])
  })

  it("paginates and sizes the chart per bar", () => {
    expect(paginateComparisonItems([1, 2, 3, 4, 5], 2, 2)).toEqual([3, 4])
    expect(chartHeightForBars(10)).toBeGreaterThan(chartHeightForBars(1))
  })

  it("parses the free top value", () => {
    expect(parseTopValue("15")).toBe(15)
    expect(parseTopValue("0")).toBeNull()
    expect(parseTopValue("")).toBeNull()
    expect(parseTopValue("1.5")).toBeNull()
    expect(parseTopValue("-3")).toBeNull()
  })
})
