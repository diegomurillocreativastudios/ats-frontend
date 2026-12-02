import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { AssessmentGlobalResultReport } from "@/components/pruebas/results/assessment-global-result-report"
import type { AssessmentGlobalResult } from "@/lib/api/recruiter-application-assessments"
import { buildHiringDecisionSummary } from "@/lib/pruebas/global-result-summary"

function makeResult(
  overrides: Partial<AssessmentGlobalResult> = {},
): AssessmentGlobalResult {
  return {
    sessionId: "ses-1",
    attemptNumber: 1,
    status: "final",
    totalPercent: 81.5,
    passingScorePercent: 65,
    passStatus: "passed",
    breakdownAvailable: true,
    algorithmVersion: "assessment-scoring-v2",
    pendingQuestions: 0,
    sourceCounts: { automatic: 8, manual: 2, ai: 0, pending: 0 },
    sections: [
      {
        key: "fundamentos",
        title: "Fundamentos .NET",
        earned: 9,
        max: 10,
        percent: 90,
        hasPending: false,
      },
    ],
    competencies: [
      {
        key: "backend",
        name: "Backend .NET",
        weightPercent: 50,
        earned: 9,
        max: 10,
        percent: 90,
        contributesToTotal: true,
        hasPending: false,
      },
      {
        key: "sql",
        name: "SQL & Datos",
        weightPercent: 30,
        earned: 7.5,
        max: 10,
        percent: 75,
        contributesToTotal: true,
        hasPending: false,
      },
      {
        key: "sec",
        name: "Seguridad",
        weightPercent: 20,
        earned: 5.5,
        max: 10,
        percent: 55,
        contributesToTotal: true,
        hasPending: false,
      },
    ],
    questions: [],
    ...overrides,
  }
}

describe("buildHiringDecisionSummary", () => {
  it("separates standout strengths from weighted gaps using passingScorePercent", () => {
    const summary = buildHiringDecisionSummary(makeResult())
    expect(summary.tone).toBe("recommended")
    expect(summary.thresholdPercent).toBe(65)
    expect(summary.strengths.map((c) => c.key)).toEqual(["backend", "sql"])
    expect(summary.gaps.map((c) => c.key)).toEqual(["sec"])
    expect(summary.topCompetency?.key).toBe("backend")
    expect(summary.lowestCompetency?.key).toBe("sec")
  })

  it("marks provisional results with provisional tone", () => {
    const summary = buildHiringDecisionSummary(
      makeResult({ status: "provisional", passStatus: null, pendingQuestions: 1 }),
    )
    expect(summary.tone).toBe("provisional")
  })
})

describe("AssessmentGlobalResultReport", () => {
  it("renders verdict, total percent, radar chart, strengths, gaps, and independent MatchScore", () => {
    render(
      <AssessmentGlobalResultReport
        globalResult={makeResult()}
        testTitle="Backend .NET & SQL"
        matchScorePercent={78.5}
      />,
    )

    expect(screen.getByTestId("global-result-verdict-badge")).toHaveTextContent(
      "Aprobado",
    )
    expect(screen.getByTestId("global-result-total-percent")).toHaveTextContent(
      "81.5%",
    )
    expect(screen.getByTestId("global-result-match-score")).toHaveTextContent(
      "78.5%",
    )
    expect(screen.getByTestId("competency-radar-chart")).toBeInTheDocument()
    expect(screen.getByText(/Competencias destacadas \(2\)/)).toBeInTheDocument()
    expect(
      screen.getByText(/Brechas \/ puntos a profundizar \(1\)/),
    ).toBeInTheDocument()
    expect(screen.getByText("Fundamentos .NET")).toBeInTheDocument()
  })
})
