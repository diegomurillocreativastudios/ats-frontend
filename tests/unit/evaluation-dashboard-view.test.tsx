import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EvaluationDashboardView } from "@/components/rrhh/evaluation-dashboard/evaluation-dashboard-view"
import type { EvaluationDashboardDto } from "@/lib/api/recruiter-evaluation-dashboard"
import { renderWithIntl } from "../helpers/render-with-intl"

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
      { key: "technical", percent: 82.0, provisional: true, weight: 1 },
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
    tests: [
      {
        category: "Technical",
        title: "Prueba .NET",
        status: "Completed",
        percent: 82.0,
        passed: true,
        provisional: true,
        pendingManualReview: true,
        assignmentId: "as-1",
      },
      {
        category: "Psychometric",
        title: "IPIP-50",
        status: "Completed",
        percent: null,
        passed: null,
        provisional: false,
        pendingManualReview: false,
        assignmentId: "as-2",
      },
    ],
    psychometricTraits: [
      {
        key: "conscientiousness",
        displayName: "Responsabilidad",
        percent: 71.0,
        level: "high",
      },
    ],
    report: {
      strongestAxisKey: "technical",
      weakestAxisKey: "psychometric",
      missingAxisKeys: ["interview"],
      positionChange: 2,
      testsTotal: 2,
      testsCompleted: 2,
      testsPassed: 1,
      testsFailed: 0,
      testsPendingReview: 1,
      aiSummaries: [],
      highlights: [
        "missing_axes",
        "ranking_improved",
        "tests_pending_review",
        "unknown_code_should_not_render",
      ],
    },
    ...overrides,
  }
}

describe("EvaluationDashboardView", () => {
  it("renders null axis as Sin datos (never 0%), provisional badge, psychometric without percent, translated highlights, and approximation note", () => {
    renderWithIntl(<EvaluationDashboardView dashboard={makeDashboard()} />)

    expect(screen.getByText("Ana López")).toBeInTheDocument()
    expect(screen.getByText("Backend Developer")).toBeInTheDocument()
    expect(screen.getByText("75.7%")).toBeInTheDocument()

    // Radar aria-label must state Sin datos for interview, never 0%
    const radar = screen.getByTestId("evaluation-axes-radar")
    expect(radar).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Entrevista Sin datos"),
    )
    expect(radar.getAttribute("aria-label")).not.toContain("Entrevista 0")

    // Provisional indicator is rendered as visible text
    expect(screen.getAllByText("Provisional").length).toBeGreaterThanOrEqual(1)

    // Psychometric test row has no percent (shows "—")
    const testsSection = screen.getByRole("region", {
      name: /pruebas asignadas/i,
    })
    const ipipItem = within(testsSection)
      .getByText("IPIP-50")
      .closest("li") as HTMLElement
    expect(within(ipipItem).queryByText(/%/)).not.toBeInTheDocument()
    expect(within(ipipItem).getAllByText("—").length).toBeGreaterThanOrEqual(1)

    // Ranking approximation note is always visible
    expect(
      screen.getByText(/ranking inicial es una aproximación/i),
    ).toBeInTheDocument()
    expect(screen.getByText("#4 de 12")).toBeInTheDocument()
    expect(screen.getByText("#2 de 9")).toBeInTheDocument()

    // Highlights are translated and unknown codes are omitted
    expect(
      screen.getByText("Faltan datos en: Entrevista."),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Subió 2 posiciones respecto al ranking inicial/i),
    ).toBeInTheDocument()
    expect(
      screen.queryByText("unknown_code_should_not_render"),
    ).not.toBeInTheDocument()
  })

  it("renders empty psychometric traits message and out-of-ranking state when withdrawn", () => {
    renderWithIntl(
      <EvaluationDashboardView
        dashboard={makeDashboard({
          psychometricTraits: [],
          ranking: {
            initialPosition: null,
            finalPosition: null,
            initialRankedCount: 10,
            finalRankedCount: 8,
            positionChange: null,
          },
        })}
      />,
    )

    expect(
      screen.getByText(/no hay un resultado psicométrico completado/i),
    ).toBeInTheDocument()
    expect(screen.getAllByText("Fuera del ranking")).toHaveLength(2)
  })
})
