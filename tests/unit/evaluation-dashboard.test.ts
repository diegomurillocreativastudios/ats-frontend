import { createElement } from "react"
import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import type { EvaluationDashboardDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  buildVacancyEvaluationApplicantOptions,
  buildVacancyEvaluationDashboardPath,
  evaluationPercentStyle,
  formatEvaluationPercent,
  getDashboardRankingStates,
  hasAxisData,
  orderEvaluationAxes,
  renderEvaluationPercent,
  resolveHighlightCode,
  resolveRankingSlotState,
} from "@/lib/rrhh/evaluation-dashboard"

function makeDashboard(
  overrides: Partial<EvaluationDashboardDto> = {},
): EvaluationDashboardDto {
  return {
    applicationId: "app-1",
    vacancyId: "vac-1",
    vacancyTitle: "Backend Developer",
    candidateProfileId: "prof-1",
    candidateName: "Ana López",
    generatedAtUtc: "2026-12-11T17:30:00Z",
    axes: [
      { key: "cv", percent: 78.5, provisional: false, weight: 1 },
      { key: "technical", percent: 82, provisional: true, weight: 1 },
      { key: "psychometric", percent: 66.7, provisional: false, weight: 1 },
      { key: "interview", percent: null, provisional: false, weight: 1 },
    ],
    overallPercent: 75.7,
    ranking: {
      initialPosition: 4,
      finalPosition: 2,
      initialRankedCount: 12,
      finalRankedCount: 9,
      positionChange: 2,
    },
    tests: [],
    psychometricTraits: [],
    report: {
      strongestAxisKey: "technical",
      weakestAxisKey: "psychometric",
      missingAxisKeys: ["interview"],
      positionChange: 2,
      testsTotal: 0,
      testsCompleted: 0,
      testsPassed: 0,
      testsFailed: 0,
      testsPendingReview: 0,
      aiSummaries: [],
      highlights: ["missing_axes", "ranking_improved"],
    },
    ...overrides,
  }
}

describe("lib/rrhh/evaluation-dashboard", () => {
  it("treats null percent as no data and 0 as valid data", () => {
    expect(hasAxisData({ percent: null })).toBe(false)
    expect(hasAxisData({ percent: 0 })).toBe(true)
    expect(hasAxisData({ percent: 75.5 })).toBe(true)
  })

  it("orders axes in fixed order cv -> technical -> psychometric -> interview", () => {
    const ordered = orderEvaluationAxes([
      { key: "interview", percent: 90, provisional: false, weight: 1 },
      { key: "cv", percent: 70, provisional: false, weight: 1 },
      { key: "psychometric", percent: null, provisional: false, weight: 1 },
      { key: "technical", percent: 80, provisional: true, weight: 1 },
    ])
    expect(ordered.map((a) => a.key)).toEqual([
      "cv",
      "technical",
      "psychometric",
      "interview",
    ])
  })

  it("resolves ranking slot states including out_of_ranking for withdrawn applications", () => {
    expect(resolveRankingSlotState(false, null)).toBe("no_score")
    expect(resolveRankingSlotState(true, null)).toBe("out_of_ranking")
    expect(resolveRankingSlotState(true, 2)).toBe("ranked")

    const withdrawn = makeDashboard({
      ranking: {
        initialPosition: null,
        finalPosition: null,
        initialRankedCount: 10,
        finalRankedCount: 8,
        positionChange: null,
      },
    })
    expect(getDashboardRankingStates(withdrawn)).toEqual({
      initial: "out_of_ranking",
      final: "out_of_ranking",
    })
  })

  it("maps known highlight codes and returns null for unknown codes", () => {
    expect(resolveHighlightCode("no_axis_data")).toBe("no_axis_data")
    expect(resolveHighlightCode("missing_axes")).toBe("missing_axes")
    expect(resolveHighlightCode("ranking_improved")).toBe("ranking_improved")
    expect(resolveHighlightCode("ranking_declined")).toBe("ranking_declined")
    expect(resolveHighlightCode("ranking_unchanged")).toBe("ranking_unchanged")
    expect(resolveHighlightCode("tests_pending_review")).toBe(
      "tests_pending_review",
    )
    expect(resolveHighlightCode("tests_failed")).toBe("tests_failed")
    expect(resolveHighlightCode("no_tests")).toBe("no_tests")
    expect(resolveHighlightCode("future_unknown_code")).toBeNull()
  })

  it("formats percent to 1 decimal place without a space", () => {
    expect(formatEvaluationPercent(82)).toBe("82.0%")
    expect(formatEvaluationPercent(75.74)).toBe("75.7%")
    expect(formatEvaluationPercent(81.9)).toBe("81.9%")
    expect(formatEvaluationPercent(64.6)).toBe("64.6%")
    expect(formatEvaluationPercent(81.9)).not.toMatch(/\s/)
    expect(evaluationPercentStyle.fontVariantNumeric).toBe("proportional-nums")
    expect(evaluationPercentStyle.fontKerning).toBe("normal")
  })

  it("renders the percent sign in its own span with one fixed gap", () => {
    for (const value of [46.4, 40.5, 48.5, 71.1, 87.1, 47.1, 100, 0]) {
      const { container, unmount } = render(
        createElement(
          "span",
          { style: evaluationPercentStyle },
          renderEvaluationPercent(value),
        ),
      )
      const mark = container.querySelector("[data-pdf-percent]")
      expect(mark).toBeInstanceOf(HTMLElement)
      const element = mark as HTMLElement
      expect(element.textContent).toBe("%")
      expect(element.style.marginLeft).toBe("0.06em")
      expect(element.style.letterSpacing).toBe("0px")
      expect(element.style.marginLeft.startsWith("-")).toBe(false)
      expect(container.textContent).toBe(formatEvaluationPercent(value))
      expect(container.textContent).not.toMatch(/\s/)
      const host = container.firstElementChild as HTMLElement
      expect(host.style.fontVariantNumeric).toBe("proportional-nums")
      expect(host.style.fontKerning).toBe("normal")
      unmount()
    }
  })

  it("extracts applicant options, omits rows without applicationId, and keeps withdrawn", () => {
    const options = buildVacancyEvaluationApplicantOptions([
      { applicationId: "app-1", name: "Ana López" },
      { name: "Sin ID" },
      {
        application_id: "app-2",
        fullName: "Carlos Ruiz",
        statusKey: "withdrawn",
      },
      { applicationId: "app-1", name: "Duplicado" },
    ])
    expect(options).toEqual([
      { applicationId: "app-1", displayName: "Ana López", isWithdrawn: false },
      {
        applicationId: "app-2",
        displayName: "Carlos Ruiz",
        isWithdrawn: true,
      },
    ])
  })

  it("builds vacancy evaluation dashboard paths with optional applicationId", () => {
    expect(buildVacancyEvaluationDashboardPath("vac-1")).toBe(
      "/portal-rrhh/pruebas?vacancyId=vac-1",
    )
    expect(buildVacancyEvaluationDashboardPath("vac-1", "app-9")).toBe(
      "/portal-rrhh/pruebas?vacancyId=vac-1&applicationId=app-9",
    )
  })
})
