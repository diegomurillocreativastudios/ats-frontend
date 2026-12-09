import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasResultsDetailScreen } from "@/components/pruebas/results/pruebas-results-detail-screen"
import esMessages from "@/messages/es.json"

// Spec docs/results-inline-integrity.md · CA-4, CA-5, CA-7 (y el bloque de resultado que antes vivía en el modal).

const { fetchResult } = vi.hoisted(() => ({ fetchResult: vi.fn() }))

vi.mock("next/navigation", () => ({
  useParams: () => ({ assignmentId: "as1" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/lib/api/recruiter-assessments-results", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-results")
  >("@/lib/api/recruiter-assessments-results")
  return { ...actual, fetchAssignmentResult: fetchResult }
})
vi.mock("@/components/pruebas/results/webcam-section", () => ({
  WebcamSection: () => <div data-testid="webcam-section" />,
}))
vi.mock("@/components/pruebas/results/integrity-timeline", () => ({
  IntegrityTimelineToggle: () => <div data-testid="integrity-timeline-toggle" />,
}))
vi.mock("@/components/pruebas/results/technical-ai-summary", () => ({
  TechnicalAiSummary: () => <div data-testid="technical-ai-summary" />,
}))

const CONTEXT = {
  candidateName: "Ana Pérez",
  testId: "test-1",
  testTitle: "Backend .NET",
  testVersionId: "ver-2",
  kind: "technical",
  vacancyId: "vac-1",
  vacancyTitle: "Dev Senior",
}

const SESSION = {
  sessionId: "s1",
  attemptNumber: 1,
  scoringStatus: "scored",
  rawScore: 8,
  maxScore: 10,
  normalizedScore: 0.8,
  openAnswers: [],
  interpretation: null,
  aiSummary: null,
  profileFit: null,
  integrityLevel: "medium",
  integrity: { level: "medium", reasons: [] },
  globalStatus: "final",
}

function renderDetail() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PruebasResultsDetailScreen />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  fetchResult.mockReset()
  fetchResult.mockResolvedValue({ ...CONTEXT, assignmentId: "as1", sessions: [SESSION] })
})

describe("PruebasResultsDetailScreen (página del resultado)", () => {
  it("CA4_ResultPage_ShowsContextAndBlock", async () => {
    renderDetail()
    expect(await screen.findByRole("heading", { name: "Resultado de Ana Pérez" })).toBeInTheDocument()
    expect(screen.getByText(/Dev Senior/)).toBeInTheDocument()
    expect(screen.getAllByText(/Backend \.NET/).length).toBeGreaterThan(0)
    expect(screen.getByText("Técnica")).toBeInTheDocument()
    expect(await screen.findByTestId("integrity-panel")).toBeInTheDocument()
    expect(screen.getByTestId("webcam-section")).toBeInTheDocument()
    expect(screen.getByTestId("integrity-timeline-toggle")).toBeInTheDocument()
    expect(fetchResult).toHaveBeenCalledTimes(1)
    expect(fetchResult).toHaveBeenCalledWith("as1")
  })

  it("CA4_ResultPage_404ShowsNotFound", async () => {
    fetchResult.mockRejectedValue({ status: 404, body: { message: "Assignment was not found." } })
    renderDetail()
    expect(await screen.findByText("Resultado no encontrado")).toBeInTheDocument()
  })

  it("CA4_ResultPage_ErrorRetries", async () => {
    fetchResult.mockRejectedValueOnce({ status: 500, body: {} })
    renderDetail()
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }))
    expect(await screen.findByRole("heading", { name: "Resultado de Ana Pérez" })).toBeInTheDocument()
  })

  it("CA5_BackLink_KeepsSelection", async () => {
    renderDetail()
    const back = await screen.findByRole("link", { name: "Volver a resultados" })
    const url = new URL(back.getAttribute("href")!, "http://x.test")
    expect(url.pathname).toBe("/portal-pruebas/resultados")
    expect(url.searchParams.get("test")).toBe("test-1")
    expect(url.searchParams.get("vacancy")).toBe("vac-1")
    expect(url.searchParams.get("version")).toBe("ver-2")
  })

  it("CA7_DirectLink_BackUsesResultContext", async () => {
    // Sin pasar por Resultados: todo sale de la respuesta del backend (CA-12).
    renderDetail()
    expect(await screen.findByRole("heading", { name: "Resultado de Ana Pérez" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Volver a resultados" }).getAttribute("href")).toContain("test=test-1")
  })

  it("explains a pre-interpretation result instead of an empty card", async () => {
    fetchResult.mockResolvedValue({
      ...CONTEXT,
      kind: "psychometric",
      assignmentId: "as1",
      sessions: [
        { sessionId: "s1", attemptNumber: 1, scoringStatus: "scored", rawScore: null, maxScore: null, normalizedScore: null, openAnswers: [], interpretation: null, aiSummary: null },
      ],
    })
    renderDetail()
    expect(await screen.findByTestId("results-comparison-legacy-note")).toHaveTextContent(
      "Este resultado no incluye interpretación",
    )
    expect(screen.queryByTestId("psychometric-generate")).not.toBeInTheDocument()
  })

  it("only shows open answers: no grading inputs, pending ones link to Review", async () => {
    fetchResult.mockResolvedValue({
      ...CONTEXT,
      assignmentId: "as1",
      sessions: [
        {
          sessionId: "sess-9",
          attemptNumber: 1,
          scoringStatus: "pending_review",
          rawScore: null,
          maxScore: null,
          normalizedScore: null,
          openAnswers: [
            { answerId: "a1", prompt: "Pregunta uno", text: "Respuesta uno", maxPoints: 5, manualPoints: null, reviewed: false },
            { answerId: "a2", prompt: "Pregunta dos", text: "Respuesta dos", maxPoints: 5, manualPoints: 4, reviewed: true },
          ],
          interpretation: null,
          aiSummary: null,
        },
      ],
    })
    renderDetail()
    expect(await screen.findByText("Respuesta uno")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Calificar|Actualizar/ })).not.toBeInTheDocument()
    const link = screen.getByTestId("results-comparison-go-review")
    expect(link).toHaveAttribute("href", "/portal-pruebas/revision/sess-9")
    expect(screen.getAllByTestId("results-comparison-go-review")).toHaveLength(1)
    expect(screen.getByTestId("results-comparison-answer-points")).toHaveTextContent("Puntos otorgados: 4 / 5")
  })

})
