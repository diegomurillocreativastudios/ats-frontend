import { render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApplicationAssessmentSuiteView } from "@/components/rrhh/application-assessment-suite-view"
import type { ApplicationAssessmentsResponse } from "@/lib/api/recruiter-application-assessments"
import esMessages from "@/messages/es.json"

// Spec docs/results-inline-integrity.md · CA-1, CA-2.

const { fetchResult } = vi.hoisted(() => ({ fetchResult: vi.fn() }))

vi.mock("@/lib/api/recruiter-assessments-results", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-results")
  >("@/lib/api/recruiter-assessments-results")
  return { ...actual, fetchAssignmentResult: fetchResult }
})
// Cada pieza del bloque carga sus propios datos; aquí solo importa que se pinte.
vi.mock("@/components/pruebas/results/webcam-section", () => ({
  WebcamSection: () => <div data-testid="webcam-section" />,
}))
vi.mock("@/components/pruebas/results/integrity-timeline", () => ({
  IntegrityTimelineToggle: () => <div data-testid="integrity-timeline-toggle" />,
}))
vi.mock("@/components/pruebas/results/technical-ai-summary", () => ({
  TechnicalAiSummary: () => <div data-testid="technical-ai-summary" />,
}))

const SUITE: ApplicationAssessmentsResponse = {
  applicationId: "app-1",
  assignments: [
    {
      assignmentId: "asg-tech-1",
      status: "Completed",
      vacancyAssessmentId: "va-1",
      assessmentTitle: "Backend .NET",
      pendingManualReview: false,
      sessions: [],
      globalResult: {
        sessionId: "s-1",
        attemptNumber: 1,
        status: "final",
        totalPercent: 85,
        passingScorePercent: 65,
        passStatus: "passed",
        breakdownAvailable: true,
        algorithmVersion: "assessment-scoring-v2",
        pendingQuestions: 0,
        sourceCounts: { automatic: 5, manual: 0, ai: 0, pending: 0 },
        sections: [],
        competencies: [],
        questions: [],
      },
    },
  ],
}

beforeEach(() => {
  fetchResult.mockReset()
  fetchResult.mockResolvedValue({
    assignmentId: "asg-tech-1",
    sessions: [
      {
        sessionId: "s-1",
        attemptNumber: 1,
        scoringStatus: "scored",
        rawScore: 17,
        maxScore: 20,
        normalizedScore: 0.85,
        openAnswers: [],
        interpretation: null,
        aiSummary: null,
        profileFit: null,
        integrityLevel: "medium",
        integrity: { level: "medium", reasons: [] },
        globalStatus: "final",
      },
    ],
  })
})

function renderSuite(initialAssignmentId?: string, suite: ApplicationAssessmentsResponse = SUITE) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <ApplicationAssessmentSuiteView
        applicationId="app-1"
        candidateName="Lucía Paredes"
        initialAssignmentId={initialAssignmentId}
        loadAssessments={async () => suite}
      />
    </NextIntlClientProvider>,
  )
}

describe("ApplicationAssessmentSuiteView · pestaña técnica", () => {
  it("CA1_TechnicalTab_ShowsIntegrityBlockBelowScore", async () => {
    renderSuite()
    await waitFor(() =>
      expect(screen.getByTestId("global-result-total-percent")).toBeInTheDocument(),
    )
    const block = await screen.findByTestId("suite-technical-result")
    await waitFor(() => expect(fetchResult).toHaveBeenCalledWith("asg-tech-1"))
    expect(await within(block).findByTestId("integrity-panel")).toBeInTheDocument()
    expect(within(block).getByTestId("webcam-section")).toBeInTheDocument()
    expect(within(block).getByTestId("integrity-timeline-toggle")).toBeInTheDocument()

    // Debajo del reporte de puntaje.
    const score = screen.getByTestId("global-result-total-percent")
    expect(
      score.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("CA2_TechnicalTab_HidesKindBadge", async () => {
    renderSuite()
    const block = await screen.findByTestId("suite-technical-result")
    await within(block).findByTestId("integrity-panel")
    expect(within(block).queryByText("Técnica")).not.toBeInTheDocument()
  })
})

// Spec docs/results-inline-integrity.md · CA-11.
describe("ApplicationAssessmentSuiteView · pestaña por URL", () => {
  const TWO: ApplicationAssessmentsResponse = {
    ...SUITE,
    assignments: [
      SUITE.assignments[0],
      { ...SUITE.assignments[0], assignmentId: "asg-tech-2", assessmentTitle: "Arquitectura" },
    ],
  }

  it("CA11_AssignmentIdParam_SelectsTab", async () => {
    renderSuite("asg-tech-2", TWO)
    const tab = await screen.findByTestId("suite-tab-asg-tech-2")
    expect(tab).toHaveAttribute("aria-selected", "true")
  })

  it("CA11_UnknownAssignmentId_FallsBack", async () => {
    renderSuite("nope", TWO)
    const tab = await screen.findByTestId("suite-tab-asg-tech-1")
    expect(tab).toHaveAttribute("aria-selected", "true")
  })
})
