import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EvaluationOverviewPdfDocument } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-pdf-document"
import type {
  EvaluationDashboardDto,
  EvaluationDashboardPageDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import { adaptLegacyEvaluationDashboardPage } from "@/lib/rrhh/candidate-evaluation-report"
import { createDefaultEvaluationOverviewFilters } from "@/lib/rrhh/evaluation-overview"
import { renderWithIntl } from "../helpers/render-with-intl"

function makeItem(
  overrides: Partial<EvaluationDashboardDto> = {},
): EvaluationDashboardDto {
  return {
    applicationId: "app-1",
    vacancyId: "vac-1",
    vacancyTitle: "Backend Developer",
    candidateProfileId: "prof-1",
    candidateName: "Ana María López García",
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
    psychometricTraits: [
      {
        key: "conscientiousness",
        displayName: "Responsabilidad",
        percent: 71,
        level: "high",
      },
    ],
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
      aiSummaries: [
        {
          category: "Technical",
          title: "Resumen .NET",
          overview: "Buen dominio técnico en el stack solicitado.",
        },
      ],
      highlights: ["ranking_improved"],
    },
    ...overrides,
  }
}

function makePage(
  items: EvaluationDashboardDto[],
): EvaluationDashboardPageDto {
  return {
    generatedAtUtc: "2026-12-11T17:30:00Z",
    items,
    page: 1,
    pageSize: items.length,
    totalCount: items.length,
    totalPages: 1,
    aggregates: {
      overallAveragePercent: 75.7,
      axisAverages: [
        { key: "cv", averagePercent: 78.5, sampleCount: 1 },
        { key: "technical", averagePercent: 82, sampleCount: 1 },
        { key: "psychometric", averagePercent: 66.7, sampleCount: 1 },
        { key: "interview", averagePercent: null, sampleCount: 0 },
      ],
      distribution: [{ bucket: "70-80", count: 1 }],
      rankingChange: { improved: 1, declined: 0, unchanged: 0, unranked: 0 },
      highlightCounts: { ranking_improved: 1 },
      tests: {
        assigned: 1,
        completed: 1,
        passed: 1,
        failed: 0,
        pendingReview: 0,
      },
      byVacancy: [
        {
          vacancyId: "vac-1",
          vacancyTitle: "Backend Developer",
          candidateCount: 1,
          axes: [{ key: "cv", avgPercent: 78.5, sampleCount: 1 }],
          testsByStatus: { Completed: 1 },
        },
        {
          vacancyId: "vac-2",
          vacancyTitle: "Frontend Developer",
          candidateCount: 1,
          axes: [{ key: "cv", avgPercent: 70, sampleCount: 1 }],
          testsByStatus: { Completed: 1 },
        },
      ],
      correlation: null,
    },
  }
}

describe("EvaluationOverviewPdfDocument", () => {
  it("renders full names, open AI summaries, and no screen controls", () => {
    const page = makePage([
      makeItem(),
      makeItem({
        applicationId: "app-2",
        candidateName: "Carlos Antonio Hernández",
        vacancyTitle: "Frontend Developer",
      }),
    ])

    const model = adaptLegacyEvaluationDashboardPage(page)
    const { container } = renderWithIntl(
      <EvaluationOverviewPdfDocument
        model={model}
        filters={{
          ...createDefaultEvaluationOverviewFilters(),
          search: "Ana",
        }}
        vacancies={[
          {
            vacancyId: "vac-1",
            title: "Backend Developer",
            candidateCount: 1,
          },
        ]}
        kpis={{
          totalApplications: 2,
          uniqueCandidates: 2,
          avgCv: 78.5,
          avgCvSample: 1,
          avgCombined: 75.7,
          avgCombinedSample: 2,
          completed: 1,
          passed: 1,
          pendingReview: 0,
          improved: 1,
        }}
      />,
    )

    expect(screen.getAllByText("Ana María López García").length).toBeGreaterThan(
      0,
    )
    expect(
      screen.getAllByText("Carlos Antonio Hernández").length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText("Buen dominio técnico en el stack solicitado.")
        .length,
    ).toBeGreaterThan(0)
    expect(screen.queryByRole("button", { name: /siguiente/i })).toBeNull()
    expect(screen.queryByRole("button", { name: /anterior/i })).toBeNull()
    expect(screen.queryByText(/ver todas/i)).toBeNull()
    expect(container.querySelectorAll("[data-pdf-block]").length).toBeGreaterThan(
      5,
    )
    expect(
      container.querySelector('[data-pdf-group^="ranking:"][data-pdf-repeat="true"]'),
    ).not.toBeNull()
    expect(container.querySelector("table thead")).not.toBeNull()
    expect(container.querySelector(".truncate")).toBeNull()
    expect(screen.queryByText("Ejes sin datos")).toBeNull()
    expect(screen.getAllByText("▲2").length).toBeGreaterThan(0)
  })
})
