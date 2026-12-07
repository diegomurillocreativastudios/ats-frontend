import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { describe, expect, it, vi } from "vitest"

import { ApplicationAssessmentSuiteView } from "@/components/rrhh/application-assessment-suite-view"
import type { ApplicationAssessmentsResponse } from "@/lib/api/recruiter-application-assessments"
import * as results from "@/lib/api/recruiter-assessments-results"
import esMessages from "@/messages/es.json"

const SUITE_FIXTURE: ApplicationAssessmentsResponse = {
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
        sections: [{ key: "core", title: "Core", earned: 8.5, max: 10, percent: 85, hasPending: false }],
        competencies: [
          { key: "api", name: "APIs", weightPercent: 40, earned: 9, max: 10, percent: 90, contributesToTotal: true, hasPending: false },
          { key: "sql", name: "SQL", weightPercent: 30, earned: 8, max: 10, percent: 80, contributesToTotal: true, hasPending: false },
          { key: "sec", name: "Seguridad", weightPercent: 30, earned: 8.5, max: 10, percent: 85, contributesToTotal: true, hasPending: false },
        ],
        questions: [],
      },
    },
    {
      assignmentId: "asg-tech-2",
      status: "Completed",
      vacancyAssessmentId: "va-2",
      assessmentTitle: "Arquitectura Cloud",
      pendingManualReview: true,
      sessions: [],
      globalResult: {
        sessionId: "s-2",
        attemptNumber: 1,
        status: "provisional",
        totalPercent: 62,
        passingScorePercent: 70,
        passStatus: null,
        breakdownAvailable: true,
        algorithmVersion: "assessment-scoring-v2",
        pendingQuestions: 1,
        sourceCounts: { automatic: 3, manual: 0, ai: 0, pending: 1 },
        sections: [],
        competencies: [],
        questions: [],
      },
    },
    {
      assignmentId: "asg-psy-1",
      status: "Completed",
      vacancyAssessmentId: "va-3",
      assessmentTitle: "Perfil de Personalidad",
      pendingManualReview: false,
      sessions: [
        {
          sessionId: "s-3",
          attemptNumber: 1,
          scoringStatus: "Scored",
          rawScore: 40,
          maxScore: null,
          normalizedScore: null,
          scoredAtUtc: "2026-10-10T10:00:00Z",
          algorithmVersion: "psychometric-v1",
          globalResult: null,
        },
      ],
      globalResult: null,
    },
  ],
}

describe("ApplicationAssessmentSuiteView", () => {
  it("renders all suite tabs and switches between multiple technical and psychometric tests", async () => {
    // La psicométrica muestra su resultado en la misma vista: se pide al endpoint de resultados.
    const fetchResult = vi.spyOn(results, "fetchAssignmentResult").mockResolvedValue({
      assignmentId: "asg-psy-1",
      sessions: [],
    } as unknown as Awaited<ReturnType<typeof results.fetchAssignmentResult>>)
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <ApplicationAssessmentSuiteView
          applicationId="app-1"
          candidateName="Lucía Paredes"
          vacancyTitle="Senior Backend"
          matchScorePercent={79.5}
          loadAssessments={async () => SUITE_FIXTURE}
        />
      </NextIntlClientProvider>,
    )

    await waitFor(() =>
      expect(screen.getByTestId("application-suite-view")).toBeInTheDocument(),
    )

    expect(screen.getByTestId("suite-tab-asg-tech-1")).toHaveTextContent(
      "85% · Aprobado",
    )
    expect(screen.getByTestId("suite-tab-asg-tech-2")).toHaveTextContent(
      "62% · Provisional",
    )
    expect(screen.getByTestId("suite-tab-asg-psy-1")).toHaveTextContent(
      "Psicométrica",
    )
    expect(screen.getByTestId("global-result-total-percent")).toHaveTextContent(
      "85.0%",
    )

    fireEvent.click(screen.getByTestId("suite-tab-asg-tech-2"))
    expect(screen.getByTestId("global-result-total-percent")).toHaveTextContent(
      "62.0%",
    )
    expect(screen.getByTestId("global-result-verdict-badge")).toHaveTextContent(
      "Provisional",
    )

    fireEvent.click(screen.getByTestId("suite-tab-asg-psy-1"))
    expect(screen.getByTestId("suite-psychometric-panel")).toBeInTheDocument()
    expect(screen.getByTestId("suite-psychometric-result")).toBeInTheDocument()
    await waitFor(() => expect(fetchResult).toHaveBeenCalledWith("asg-psy-1"))
  })
})
