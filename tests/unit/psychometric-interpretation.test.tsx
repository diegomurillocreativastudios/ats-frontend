import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PsychometricInterpretation } from "@/components/pruebas/results/psychometric-interpretation"
import {
  classifyAiSummaryError,
  normalizeAssignmentResult,
  type AssignmentResultSession,
  type PsychometricAiSummary,
  type PsychometricScale,
} from "@/lib/api/recruiter-assessments-results"
import esMessages from "@/messages/es.json"

const { generateMock } = vi.hoisted(() => ({ generateMock: vi.fn() }))

vi.mock("@/lib/api/recruiter-assessments-results", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-results")
  >("@/lib/api/recruiter-assessments-results")
  return { ...actual, generateAssignmentAiSummary: generateMock }
})

const facet = (key: string, displayName: string, percent: number): PsychometricScale => ({
  key,
  displayName,
  percent,
  level: "high",
  text: `Texto ${displayName}`,
  itemCount: 4,
  facets: [],
})

const trait = (over: Partial<PsychometricScale> = {}): PsychometricScale => ({
  key: "conscientiousness",
  displayName: "Responsabilidad",
  percent: 73,
  level: "high",
  text: "Suele ser organizado.",
  itemCount: 24,
  facets: [],
  ...over,
})

const summary = (over: Partial<PsychometricAiSummary> = {}): PsychometricAiSummary => ({
  isAiGenerated: true,
  validityStatus: "reliable",
  overview: "Primer párrafo.\n\nSegundo párrafo.",
  alignment: [
    { scaleKey: "orderliness", displayName: "Orden", percent: 81.3, level: "high", kind: "strength", text: "Orden alto." },
    { scaleKey: "achievement-striving", displayName: "Afán de logro", percent: 56.3, level: "medium", kind: "explore", text: "Explorar motivación." },
  ],
  interviewQuestions: ["¿Cómo te organizas?", "¿Qué retos asumes?"],
  validityNote: null,
  model: "m",
  promptVersion: "v1",
  generatedAtUtc: "2026-11-30T18:05:31Z",
  generatedByUserId: null,
  profileVersion: null,
  profileOutdated: false,
  integrityNote: null,
  integrityLevel: null,
  ...over,
})

function makeSession(
  over: Partial<AssignmentResultSession> = {},
): AssignmentResultSession {
  return {
    sessionId: "s1",
    attemptNumber: 1,
    scoringStatus: "scored",
    rawScore: null,
    maxScore: null,
    normalizedScore: null,
    openAnswers: [],
    interpretation: {
      validity: { status: "reliable", neverDisqualifies: true, flags: [] },
      traits: [trait()],
    },
    aiSummary: null,
    profileFit: null,
    integrityLevel: null,
    integrity: null,
    ...over,
  }
}

function renderIt(
  session: AssignmentResultSession,
  { canGenerate = true, onChange = vi.fn() } = {},
) {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PsychometricInterpretation
        assignmentId="as1"
        session={session}
        canGenerateSummary={canGenerate}
        onSummaryChange={onChange}
      />
    </NextIntlClientProvider>,
  )
  return onChange
}

beforeEach(() => {
  generateMock.mockReset()
})

describe("PsychometricInterpretation validity", () => {
  it("shows a discreet chip and the traits when reliable", () => {
    renderIt(makeSession())
    expect(screen.getByTestId("psychometric-validity")).toHaveAttribute("data-status", "reliable")
    expect(screen.getByText("Respuestas confiables")).toBeInTheDocument()
    expect(screen.getByText("73 %")).toBeInTheDocument()
    expect(screen.getByText("Suele ser organizado.")).toBeInTheDocument()
  })

  it("shows the amber caution banner with every formatted reason", () => {
    renderIt(
      makeSession({
        interpretation: {
          validity: {
            status: "caution",
            neverDisqualifies: true,
            flags: [
              { code: "same_answers", value: 1, threshold: 0.8 },
              { code: "long_string", value: 20, threshold: 10 },
              { code: "too_fast", value: 0.9, threshold: 2 },
              { code: "inconsistent", value: 1, threshold: 0.5 },
              { code: "brand_new_code", value: 3, threshold: 1 },
            ],
          },
          traits: [trait()],
        },
      }),
    )
    const banner = screen.getByTestId("psychometric-validity")
    expect(banner).toHaveAttribute("data-status", "caution")
    expect(banner.className).toContain("orange")
    expect(screen.getByText("Interpretar con cautela")).toBeInTheDocument()
    expect(screen.getByText("Respondió el 100% de las preguntas con la misma opción.")).toBeInTheDocument()
    expect(screen.getByText("Contestó 20 preguntas seguidas con la misma opción.")).toBeInTheDocument()
    expect(screen.getByText("Respondió muy rápido: 0.9 s por pregunta (mínimo esperado: 2 s).")).toBeInTheDocument()
    expect(screen.getByText("Dio respuestas contradictorias en el 100% de las escalas revisadas.")).toBeInTheDocument()
    expect(screen.getByText("Patrón de respuestas inusual.")).toBeInTheDocument()
    expect(screen.getByText("Este aviso es informativo y no descalifica al candidato.")).toBeInTheDocument()
    // Never blocks: the traits and the AI button are still there.
    expect(screen.getByText("Responsabilidad")).toBeInTheDocument()
    expect(screen.getByTestId("psychometric-generate")).toBeInTheDocument()
  })

  it("shows the incomplete banner without traits or AI button", () => {
    renderIt(
      makeSession({
        interpretation: {
          validity: {
            status: "incomplete",
            neverDisqualifies: true,
            flags: [{ code: "incomplete", value: 18, threshold: 20 }],
          },
          traits: [],
        },
      }),
    )
    expect(screen.getByText("Prueba incompleta: no se calcularon niveles")).toBeInTheDocument()
    expect(screen.getByText("Respondió 18 de 20 preguntas.")).toBeInTheDocument()
    expect(screen.queryByTestId("psychometric-trait")).not.toBeInTheDocument()
    expect(screen.queryByTestId("psychometric-generate")).not.toBeInTheDocument()
  })

  it("renders nothing without interpretation (technical or pre-T2796)", () => {
    renderIt(makeSession({ interpretation: null }))
    expect(screen.queryByTestId("psychometric-interpretation")).not.toBeInTheDocument()
    expect(screen.queryByTestId("psychometric-generate")).not.toBeInTheDocument()
  })
})

describe("PsychometricInterpretation traits", () => {
  it("has no facets toggle for Mini-IPIP / IPIP-50", () => {
    renderIt(makeSession())
    expect(screen.queryByRole("button", { name: /Ver facetas/ })).not.toBeInTheDocument()
  })

  it("collapses facets by default and expands them on click", () => {
    renderIt(
      makeSession({
        interpretation: {
          validity: { status: "reliable", neverDisqualifies: true, flags: [] },
          traits: [trait({ facets: [facet("orderliness", "Orden", 81.3), facet("self-discipline", "Autodisciplina", 93.8)] })],
        },
      }),
    )
    const toggle = screen.getByRole("button", { name: /Ver facetas \(2\)/ })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(screen.queryByText("Orden")).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText("Orden")).toBeInTheDocument()
    expect(screen.getByText("81.3 %")).toBeInTheDocument()
  })

  it("uses the same brand dark green for every level, never red or yellow", () => {
    renderIt(
      makeSession({
        interpretation: {
          validity: { status: "reliable", neverDisqualifies: true, flags: [] },
          traits: [
            trait({ key: "a", displayName: "A", level: "low", percent: 20 }),
            trait({ key: "b", displayName: "B", level: "high", percent: 90 }),
          ],
        },
      }),
    )
    const html = screen.getByTestId("psychometric-interpretation").innerHTML
    expect(html).not.toMatch(/red-|emerald|yellow/)
    const fills = screen.getAllByTestId("psychometric-bar").map((bar) => bar.firstElementChild?.className)
    expect(fills).toHaveLength(2)
    expect(new Set(fills).size).toBe(1)
    expect(fills[0]).toContain("--color-green-dark")
  })
})

describe("PsychometricInterpretation AI summary", () => {
  it("offers the button, shows loading and then the summary in order", async () => {
    let resolve!: (value: PsychometricAiSummary) => void
    generateMock.mockReturnValue(new Promise((r) => (resolve = r)))
    const onChange = renderIt(makeSession())
    expect(generateMock).not.toHaveBeenCalled() // never on open
    fireEvent.click(screen.getByTestId("psychometric-generate"))
    expect(await screen.findByText(/Generando resumen/)).toBeInTheDocument()
    expect(generateMock).toHaveBeenCalledWith("as1")
    resolve(summary())
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("s1", expect.objectContaining({ overview: expect.any(String) })))
  })

  it("changes the loading message over time and warns when it is slow", async () => {
    vi.useFakeTimers()
    try {
      generateMock.mockReturnValue(new Promise(() => {}))
      renderIt(makeSession())
      fireEvent.click(screen.getByTestId("psychometric-generate"))
      const message = () => screen.getByTestId("psychometric-generating-message")
      expect(message()).toHaveTextContent("Generando resumen")
      act(() => { vi.advanceTimersByTime(5000) })
      expect(message()).toHaveTextContent("Analizando los rasgos")
      act(() => { vi.advanceTimersByTime(5000) })
      expect(message()).toHaveTextContent("Redactando el resumen")
      act(() => { vi.advanceTimersByTime(11000) })
      expect(message()).toHaveTextContent("tardando más de lo normal")
    } finally {
      vi.useRealTimers()
    }
  })

  it("renders the generated summary sections, footer and no validity note", () => {
    renderIt(makeSession({ aiSummary: summary() }))
    const headings = screen.getAllByRole("heading", { level: 5 }).map((h) => h.textContent)
    const order = ["Resumen", "Fortalezas para el puesto", "Puntos a explorar en la entrevista", "Preguntas sugeridas para la entrevista"]
    const positions = order.map((name) => headings.indexOf(name))
    expect(positions.every((p) => p >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(screen.getByText("Primer párrafo.")).toBeInTheDocument()
    expect(screen.getByText("Segundo párrafo.")).toBeInTheDocument()
    expect(screen.getByText(/Orden · 81.3 % · Alto/)).toBeInTheDocument()
    expect(screen.getByText(/Resumen generado por IA a partir de los resultados calculados/)).toBeInTheDocument()
    expect(screen.getByText(/Generado el/)).toBeInTheDocument()
    expect(screen.queryByTestId("psychometric-validity-note")).not.toBeInTheDocument()
    expect(screen.queryByTestId("psychometric-integrity-note")).not.toBeInTheDocument()
  })

  it("hides empty alignment groups and shows the validity note when present", () => {
    renderIt(
      makeSession({
        aiSummary: summary({
          validityStatus: "caution",
          validityNote: "Tomar con mucha cautela.",
          alignment: [
            { scaleKey: "orderliness", displayName: "Orden", percent: 81.3, level: "high", kind: "strength", text: "Orden alto." },
          ],
        }),
      }),
    )
    expect(screen.queryByText("Puntos a explorar en la entrevista")).not.toBeInTheDocument()
    expect(screen.getByTestId("psychometric-validity-note")).toHaveTextContent("Tomar con mucha cautela.")
  })

  it("T2799: shows the integrity note after the validity note, as is", () => {
    renderIt(
      makeSession({
        aiSummary: summary({
          validityNote: "Tomar con mucha cautela.",
          integrityNote: "Salió de la pestaña varias veces.",
          integrityLevel: "medium",
        }),
      }),
    )
    const validity = screen.getByTestId("psychometric-validity-note")
    const integrity = screen.getByTestId("psychometric-integrity-note")
    expect(integrity).toHaveTextContent("Integridad de la prueba")
    expect(integrity).toHaveTextContent("Salió de la pestaña varias veces.")
    expect(validity.compareDocumentPosition(integrity) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("shows the 503 text with retry and keeps the previous summary", async () => {
    generateMock.mockRejectedValue(
      Object.assign(new Error("x"), { status: 503, body: { message: "English" } }),
    )
    renderIt(makeSession({ aiSummary: summary() }))
    fireEvent.click(screen.getByTestId("psychometric-regenerate"))
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }))
    expect(await screen.findByText("La IA no pudo generar el resumen. Intenta de nuevo en un momento.")).toBeInTheDocument()
    expect(screen.queryByText("English")).not.toBeInTheDocument()
    expect(screen.getByTestId("psychometric-retry")).toBeInTheDocument()
    expect(screen.getByText("Primer párrafo.")).toBeInTheDocument()
  })

  it("asks for confirmation before regenerating and can cancel", () => {
    renderIt(makeSession({ aiSummary: summary() }))
    fireEvent.click(screen.getByTestId("psychometric-regenerate"))
    expect(screen.getByText("Se generará un nuevo resumen y reemplazará el actual. ¿Continuar?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(generateMock).not.toHaveBeenCalled()
  })

  it("does not offer generation on older attempts", () => {
    renderIt(makeSession(), { canGenerate: false })
    expect(screen.queryByTestId("psychometric-generate")).not.toBeInTheDocument()
  })
})

describe("normalizers and error classification", () => {
  const base = { assignmentId: "as1", sessions: [{ sessionId: "s1", attemptNumber: 1, scoringStatus: "Scored" }] }

  it("treats missing interpretation/aiSummary (pre-deploy backend) as null", () => {
    const result = normalizeAssignmentResult(base)
    expect(result?.sessions[0].interpretation).toBeNull()
    expect(result?.sessions[0].aiSummary).toBeNull()
  })

  it("parses interpretation, facets and keeps unknown validity codes", () => {
    const result = normalizeAssignmentResult({
      ...base,
      sessions: [
        {
          ...base.sessions[0],
          interpretation: {
            validity: { status: "caution", neverDisqualifies: true, flags: [{ code: "nuevo", value: 1, threshold: 2 }] },
            traits: [{ key: "c", displayName: "C", percent: 73, level: "high", text: null, itemCount: 24, facets: [{ key: "f", displayName: "F", percent: 50, level: "medium", text: "t", itemCount: 4, facets: [] }] }],
          },
        },
      ],
    })
    const interpretation = result?.sessions[0].interpretation
    expect(interpretation?.validity.flags[0].code).toBe("nuevo")
    expect(interpretation?.traits[0].facets).toHaveLength(1)
    expect(interpretation?.traits[0].text).toBeNull()
  })

  it("classifies errors by status only", () => {
    expect(classifyAiSummaryError({ status: 404 })).toBe("not_found")
    expect(classifyAiSummaryError({ status: 409 })).toBe("conflict")
    expect(classifyAiSummaryError({ status: 503 })).toBe("ai_failed")
    expect(classifyAiSummaryError(new Error("x"))).toBe("generic")
  })
})
