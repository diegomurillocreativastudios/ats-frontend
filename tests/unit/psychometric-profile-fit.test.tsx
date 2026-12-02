import { describe, expect, it, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PsychometricInterpretation } from "@/components/pruebas/results/psychometric-interpretation"
import { ProfileFitCountsLabel, ProfileFitView } from "@/components/pruebas/results/psychometric-profile-fit"
import {
  normalizeAssignmentResult,
  type AssignmentResultSession,
} from "@/lib/api/recruiter-assessments-results"
import { normalizeProfileFit } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import esMessages from "@/messages/es.json"

vi.mock("@/lib/api/recruiter-assessments-results", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/recruiter-assessments-results")>(
    "@/lib/api/recruiter-assessments-results",
  )
  return { ...actual, generateAssignmentAiSummary: vi.fn() }
})

const RAW_FIT = {
  profileVersion: 2,
  profileDescription: "Perfil",
  total: 5,
  inside: 1,
  exceeds: 1,
  outside: 1,
  borderline: 1,
  notMeasured: 1,
  traits: [
    {
      traitKey: "responsabilidad",
      traitName: "Responsabilidad",
      expectedLevels: ["high"],
      status: "inside",
      scales: [{ scaleKey: "c", displayName: "Responsabilidad", percent: 75, level: "high", expectedLevels: ["high"], status: "inside", withinExpected: true }],
    },
    {
      traitKey: "calma",
      traitName: "Calma bajo presión",
      expectedLevels: ["high"],
      status: "outside",
      scales: [{ scaleKey: "n", displayName: "Neuroticismo", percent: 70, level: "high", expectedLevels: ["low"], status: "outside", withinExpected: false }],
    },
    {
      traitKey: "estabilidad",
      traitName: "Estabilidad",
      expectedLevels: ["medium"],
      status: "exceeds",
      scales: [{ scaleKey: "e", displayName: "Estabilidad emocional", percent: 70, level: "high", expectedLevels: ["medium"], status: "exceeds", withinExpected: false }],
    },
    { traitKey: "orden", traitName: "Orden", expectedLevels: ["medium", "high"], status: "borderline", scales: [] },
    { traitKey: "apertura", traitName: "Apertura", expectedLevels: ["medium"], status: "not_measured", scales: [] },
  ],
}

function withIntl(node: React.ReactNode) {
  return (
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {node}
    </NextIntlClientProvider>
  )
}

describe("ProfileFitView", () => {
  const fit = normalizeProfileFit(RAW_FIT)

  it("muestra el estado de cada rasgo en texto y la leyenda de no descarte", () => {
    render(withIntl(<ProfileFitView fit={fit!} />))

    expect(screen.getByText("Comparación con el perfil esperado; no descarta ni ordena candidatos.")).toBeInTheDocument()
    expect(screen.getByText("2 de 5 cumplen lo esperado")).toBeInTheDocument()
    expect(screen.getByText("Dentro de lo esperado")).toBeInTheDocument()
    expect(screen.getByText("Por encima de lo esperado")).toBeInTheDocument()
    expect(screen.getByText("Por debajo de lo esperado")).toBeInTheDocument()
    expect(screen.getByText("En el límite")).toBeInTheDocument()
    expect(screen.getByText("Esta prueba no mide este rasgo")).toBeInTheDocument()
  })

  it("muestra el nivel del rasgo y, aparte, el de la escala", () => {
    render(withIntl(<ProfileFitView fit={fit!} />))

    const calma = screen.getByText("Calma bajo presión").closest("li") as HTMLElement
    expect(within(calma).getByText("Esperado: Alto")).toBeInTheDocument()
    expect(within(calma).getByText(/Neuroticismo: alto \(70% de la escala; esperado: bajo\)/)).toBeInTheDocument()
    const orden = screen.getByText("Orden").closest("li") as HTMLElement
    expect(within(orden).getByText("Esperado: Medio a alto")).toBeInTheDocument()
  })
})

describe("ProfileFitCountsLabel", () => {
  it("muestra 'X de N cumplen lo esperado' (dentro + por encima) y chips solo si hay", () => {
    render(
      withIntl(
        <ProfileFitCountsLabel
          counts={{ profileVersion: 2, total: 7, inside: 3, exceeds: 1, outside: 1, borderline: 1, notMeasured: 1 }}
        />,
      ),
    )
    expect(screen.getByText("4 de 7 cumplen lo esperado")).toBeInTheDocument()
    expect(screen.getByText("1 por debajo")).toBeInTheDocument()
    expect(screen.getByText("1 en el límite")).toBeInTheDocument()
    expect(screen.getByText("1 sin medir")).toBeInTheDocument()
  })

  it("muestra un guion cuando no aplica", () => {
    render(withIntl(<ProfileFitCountsLabel counts={null} />))
    expect(screen.getByText("—")).toBeInTheDocument()
  })
})

describe("PsychometricInterpretation con perfil esperado", () => {
  const rawSession = (over: Record<string, unknown> = {}) => ({
    assignmentId: "as1",
    sessions: [
      {
        sessionId: "s1",
        attemptNumber: 1,
        scoringStatus: "scored",
        interpretation: {
          validity: { status: "reliable", neverDisqualifies: true, flags: [] },
          traits: [{ key: "c", displayName: "Responsabilidad", percent: 73, level: "high", text: "t", itemCount: 24, facets: [] }],
        },
        aiSummary: null,
        profileFit: null,
        ...over,
      },
    ],
  })

  const session = (over: Record<string, unknown> = {}): AssignmentResultSession =>
    normalizeAssignmentResult(rawSession(over))!.sessions[0]

  const renderIt = (value: AssignmentResultSession) =>
    render(
      withIntl(
        <PsychometricInterpretation assignmentId="as1" session={value} canGenerateSummary onSummaryChange={vi.fn()} />,
      ),
    )

  it("no pinta la comparación si profileFit es null", () => {
    renderIt(session())
    expect(screen.queryByTestId("psychometric-profile-fit")).not.toBeInTheDocument()
  })

  it("pinta la comparación cuando el back manda profileFit", () => {
    renderIt(session({ profileFit: RAW_FIT }))
    expect(screen.getByTestId("psychometric-profile-fit")).toBeInTheDocument()
  })

  it("avisa que el resumen se generó con un perfil anterior", () => {
    renderIt(
      session({
        aiSummary: {
          overview: "Resumen.",
          validityStatus: "reliable",
          alignment: [],
          interviewQuestions: [],
          model: "m",
          promptVersion: "p",
          generatedAtUtc: "2026-12-01T12:00:00Z",
          profileVersion: 1,
          profileOutdated: true,
        },
      }),
    )
    expect(screen.getByTestId("psychometric-summary-outdated")).toHaveTextContent(
      "Este resumen se generó con un perfil anterior; puedes regenerarlo.",
    )
    expect(screen.getByTestId("psychometric-regenerate")).toBeInTheDocument()
  })

  it("no avisa si el resumen está al día", () => {
    renderIt(
      session({
        aiSummary: {
          overview: "Resumen.",
          validityStatus: "reliable",
          alignment: [],
          interviewQuestions: [],
          model: "m",
          promptVersion: "p",
          generatedAtUtc: "2026-12-01T12:00:00Z",
          profileVersion: 2,
          profileOutdated: false,
        },
      }),
    )
    expect(screen.queryByTestId("psychometric-summary-outdated")).not.toBeInTheDocument()
  })
})
