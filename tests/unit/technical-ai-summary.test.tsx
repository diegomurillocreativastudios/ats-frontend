import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { TechnicalAiSummary } from "@/components/pruebas/results/technical-ai-summary"
import {
  normalizeAiSummary,
  type AssignmentResultSession,
  type PsychometricAiSummary,
} from "@/lib/api/recruiter-assessments-results"
import esMessages from "@/messages/es.json"

const api = vi.hoisted(() => ({ generateAssignmentAiSummary: vi.fn() }))

vi.mock("@/lib/api/recruiter-assessments-results", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessments-results")>()
  return { ...actual, ...api }
})

const RAW_SUMMARY = {
  kind: "technical",
  overview: "Primer párrafo.\n\nSegundo <b>párrafo</b>.",
  alignment: [
    { scaleKey: "sql", displayName: "SQL", percent: 80, level: "high", kind: "strength", text: "Domina JOINs." },
    { scaleKey: "idx", displayName: "Índices", percent: 30, level: "low", kind: "explore", text: "Verificar índices." },
  ],
  interviewQuestions: ["¿Cómo optimizas una consulta lenta?"],
  integrityLevel: "medium",
  integrityNote: "En la pregunta 2 pegó casi toda la respuesta.",
  integrityQuestions: [
    { order: 1, prompt: "Explica un JOIN", earned: 4, max: 5, awayCount: 0, awaySeconds: 0, copies: 0, pastes: 0, pastedChars: 0, pastedShare: 0, flagged: false },
    { order: 2, prompt: "Define un índice", earned: 1, max: 5, awayCount: 2, awaySeconds: 45, copies: 1, pastes: 1, pastedChars: 240, pastedShare: 0.6, flagged: true },
  ],
  validityNote: null,
  generatedAtUtc: "2026-12-04T10:00:00Z",
  generatedByUserId: "u1",
  model: "m",
  promptVersion: "v1",
}

function session(over: Partial<AssignmentResultSession> = {}): AssignmentResultSession {
  return {
    sessionId: "s1",
    attemptNumber: 1,
    scoringStatus: "scored",
    rawScore: 5,
    maxScore: 10,
    normalizedScore: 0.5,
    openAnswers: [],
    interpretation: null,
    aiSummary: null,
    profileFit: null,
    integrityLevel: null,
    integrity: null,
    ...over,
  }
}

function renderSummary(s: AssignmentResultSession, canGenerate = true, onChange = vi.fn()) {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <TechnicalAiSummary assignmentId="a1" session={s} canGenerateSummary={canGenerate} onSummaryChange={onChange} />
    </NextIntlClientProvider>,
  )
  return onChange
}

beforeEach(() => vi.clearAllMocks())

describe("T2799 fase 3: normalización", () => {
  it("lee kind técnico, integrityQuestions y descarta filas sin número de pregunta", () => {
    const summary = normalizeAiSummary({
      ...RAW_SUMMARY,
      integrityQuestions: [...RAW_SUMMARY.integrityQuestions, { prompt: "sin order" }],
    })!
    expect(summary.kind).toBe("technical")
    expect(summary.integrityQuestions).toHaveLength(2)
    expect(summary.integrityQuestions?.[1]).toMatchObject({ order: 2, flagged: true, pastedShare: 0.6, awaySeconds: 45 })
    expect(summary.integrityLevel).toBe("medium")
  })

  it("sin kind es psicométrica y sin integrityQuestions queda vacío", () => {
    const summary = normalizeAiSummary({ overview: "x" })!
    expect(summary.kind).toBe("psychometric")
    expect(summary.integrityQuestions).toEqual([])
  })
})

describe("T2799 fase 3: resumen técnico", () => {
  it("resultado final sin resumen: botón activo; genera, muestra loader y entrega el resumen", async () => {
    let resolve!: (value: PsychometricAiSummary) => void
    api.generateAssignmentAiSummary.mockReturnValue(new Promise((r) => (resolve = r)))
    const onChange = renderSummary(session())
    const button = screen.getByTestId("technical-generate")
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(api.generateAssignmentAiSummary).toHaveBeenCalledWith("a1")
    expect(await screen.findByTestId("technical-generating")).toBeInTheDocument()
    expect(screen.queryByTestId("technical-generate")).toBeNull()
    resolve(normalizeAiSummary(RAW_SUMMARY)!)
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("s1", expect.objectContaining({ kind: "technical" })))
  })

  it("el estado final sale de globalResult, no de scoringStatus", () => {
    renderSummary(session({ scoringStatus: "scored", globalStatus: "provisional" }))
    expect(screen.getByTestId("technical-generate")).toBeDisabled()
  })

  it("normaliza globalResult.status del resultado de la sesión", async () => {
    const { normalizeAssignmentResult } = await import("@/lib/api/recruiter-assessments-results")
    const result = normalizeAssignmentResult({
      assignmentId: "a",
      sessions: [
        { sessionId: "s1", globalResult: { status: "final" } },
        { sessionId: "s2" },
      ],
    })
    expect(result?.sessions.map((x) => x.globalStatus)).toEqual(["final", null])
  })

  it("resultado provisional: botón deshabilitado con el aviso para terminar la revisión", () => {
    renderSummary(session({ scoringStatus: "pending_review" }))
    expect(screen.getByTestId("technical-generate")).toBeDisabled()
    expect(screen.getByTestId("technical-finish-review")).toHaveTextContent("Termina la revisión para generar el resumen")
  })

  it("otro intento sin resumen no muestra nada", () => {
    renderSummary(session(), false)
    expect(screen.queryByTestId("technical-ai-section")).toBeNull()
  })

  it("pinta resumen, competencias (primero a verificar), preguntas e integridad", () => {
    renderSummary(session({ aiSummary: normalizeAiSummary(RAW_SUMMARY)! }))
    const view = screen.getByTestId("technical-summary")
    expect(screen.getByText("Generado por IA, revisar")).toBeInTheDocument()
    expect(within(view).getByText("Primer párrafo.")).toBeInTheDocument()
    // Texto plano: el HTML del modelo no se interpreta.
    expect(within(view).getByText("Segundo <b>párrafo</b>.")).toBeInTheDocument()
    expect(view.querySelector("b")).toBeNull()
    const headings = within(view).getAllByRole("heading", { level: 5 }).map((h) => h.textContent)
    expect(headings.indexOf("Competencias a verificar en la entrevista")).toBeLessThan(headings.indexOf("Fortalezas"))
    expect(within(view).getByText("¿Cómo optimizas una consulta lenta?")).toBeInTheDocument()
    expect(screen.getByTestId("technical-integrity-note")).toHaveTextContent("pegó casi toda la respuesta")
    expect(screen.getByTestId("integrity-chip")).toHaveAttribute("data-level", "medium")
    expect(screen.getByText(/no prueban por sí solas cómo se respondió/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Ver línea de tiempo detallada" })).toBeInTheDocument()
  })

  it("la tabla resalta con texto las filas marcadas y formatea los datos", () => {
    renderSummary(session({ aiSummary: normalizeAiSummary(RAW_SUMMARY)! }))
    const rows = screen.getAllByTestId("technical-integrity-row")
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveAttribute("data-flagged", "false")
    expect(rows[1]).toHaveAttribute("data-flagged", "true")
    expect(within(rows[1]).getByText("Marcada")).toBeInTheDocument()
    expect(within(rows[1]).getByText("1 / 5")).toBeInTheDocument()
    expect(within(rows[1]).getByText("2 veces · 45 s")).toBeInTheDocument()
    expect(within(rows[1]).getByText("1 vez (240 car.)")).toBeInTheDocument()
    expect(within(rows[1]).getByText("60 %")).toBeInTheDocument()
  })

  it("sin señales no muestra el bloque de integridad", () => {
    renderSummary(
      session({
        aiSummary: normalizeAiSummary({ ...RAW_SUMMARY, integrityNote: null, integrityQuestions: [], integrityLevel: null })!,
      }),
    )
    expect(screen.queryByTestId("technical-integrity")).toBeNull()
  })

  it("Regenerar pide confirmación antes de llamar; en provisional no se ofrece", () => {
    api.generateAssignmentAiSummary.mockResolvedValue(normalizeAiSummary(RAW_SUMMARY)!)
    const { unmount } = render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <TechnicalAiSummary
          assignmentId="a1"
          session={session({ aiSummary: normalizeAiSummary(RAW_SUMMARY)! })}
          canGenerateSummary
          onSummaryChange={vi.fn()}
        />
      </NextIntlClientProvider>,
    )
    fireEvent.click(screen.getByTestId("technical-regenerate"))
    expect(api.generateAssignmentAiSummary).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }))
    expect(api.generateAssignmentAiSummary).toHaveBeenCalledTimes(1)
    unmount()
    renderSummary(session({ scoringStatus: "pending_review", aiSummary: normalizeAiSummary(RAW_SUMMARY)! }))
    expect(screen.queryByTestId("technical-regenerate")).toBeNull()
  })

  it.each([
    [503, "La IA no pudo escribir el resumen. Intenta de nuevo.", true],
    [409, "El resultado aún no es final. Termina la revisión para generar el resumen.", false],
    [404, "No se encontró la evaluación o no tienes acceso.", false],
  ])("error %s muestra su mensaje (reintentar: %s)", async (status, message, hasRetry) => {
    api.generateAssignmentAiSummary.mockRejectedValue({ status })
    renderSummary(session())
    fireEvent.click(screen.getByTestId("technical-generate"))
    expect(await screen.findByRole("alert")).toHaveTextContent(message)
    expect(!!screen.queryByTestId("technical-retry")).toBe(hasRetry)
  })
})
