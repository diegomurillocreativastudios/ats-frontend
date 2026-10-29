import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasEvaluationCandidatePreview } from "@/components/pruebas/evaluations/pruebas-evaluation-candidate-preview"
import esMessages from "@/messages/es.json"

const getAssessmentTestDetail = vi.fn()

vi.mock("@/lib/api/recruiter-assessments-tests", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-tests")
  >("@/lib/api/recruiter-assessments-tests")
  return {
    ...actual,
    getAssessmentTestDetail: (...args: unknown[]) =>
      getAssessmentTestDetail(...args),
  }
})

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string
    children: ReactNode
    className?: string
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

function renderPreview() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PruebasEvaluationCandidatePreview testId="t-pub" />
    </NextIntlClientProvider>,
  )
}

function detail(options: {
  kind?: "technical" | "psychometric"
  questions?: Array<{
    id: string
    prompt: string
  }>
}) {
  const questions = options.questions ?? [
    { id: "q1", prompt: "¿Cuál es la capital?" },
  ]
  return {
    test: {
      id: "t-pub",
      title: "Razonamiento lógico",
      description: "Desc",
      kind: options.kind ?? "technical",
      lifecycleStatus: "published",
      draftVersion: 1,
      createdAt: "2026-09-01T00:00:00Z",
    },
    openDraft: null,
    versions: [
      {
        id: "v1",
        testId: "t-pub",
        versionNumber: 1,
        instructions: "Lee con calma.",
        durationMinutes: 45,
        maxAttempts: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        questionIds: questions.map((question) => question.id),
      },
    ],
    currentQuestions: questions.map((question) => ({
      id: question.id,
      kind: "single_choice" as const,
      prompt: question.prompt,
      options: [
        { id: "a", label: "Madrid" },
        { id: "b", label: "Lima" },
      ],
      correctOptionId: "a",
      points: 5,
    })),
  }
}

beforeEach(() => {
  getAssessmentTestDetail.mockReset()
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("PruebasEvaluationCandidatePreview", () => {
  it("starts on the presentation and reveals one question at a time", async () => {
    getAssessmentTestDetail.mockResolvedValue(
      detail({
        questions: [
          { id: "q1", prompt: "¿Cuál es la capital?" },
          { id: "q2", prompt: "¿Cuál es el río?" },
        ],
      }),
    )

    renderPreview()

    expect(
      await screen.findByText(
        "Vista para el personal. Así verá el candidato la prueba. No se envía ningún intento.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "ApplicanTree" })).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Razonamiento lógico" }),
    ).toHaveClass("font-display")
    expect(screen.getByText("Lee con calma.")).toBeInTheDocument()
    expect(screen.queryByText("¿Cuál es la capital?")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Anterior" }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Comenzar" }))

    expect(
      screen.getByRole("heading", { name: "Pregunta 1 de 2" }),
    ).toHaveFocus()
    expect(screen.getByText("¿Cuál es la capital?")).toBeInTheDocument()
    expect(screen.getByText("Madrid")).toBeInTheDocument()
    expect(screen.queryByText("¿Cuál es el río?")).not.toBeInTheDocument()
    expect(screen.queryByText("Lee con calma.")).not.toBeInTheDocument()
    expect(screen.queryByText(/correcta/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/5 pts/i)).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        "Así verá el candidato la pregunta. No se muestran respuestas correctas ni puntuaciones.",
      ),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Anterior" }))
    expect(
      screen.getByRole("heading", { name: "Razonamiento lógico" }),
    ).toHaveFocus()
    expect(screen.queryByText("¿Cuál es la capital?")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Comenzar" }))
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    expect(
      screen.getByRole("heading", { name: "Pregunta 2 de 2" }),
    ).toBeInTheDocument()
    expect(screen.getByText("¿Cuál es el río?")).toBeInTheDocument()
    expect(screen.queryByText("¿Cuál es la capital?")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Anterior" }))
    expect(screen.getByText("¿Cuál es la capital?")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    expect(
      screen.getByRole("heading", { name: "Fin de la vista previa" }),
    ).toHaveFocus()
    expect(
      screen.getByText(
        "Así termina la prueba para el candidato. No se envió ningún intento y no se muestra ningún puntaje.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText("¿Cuál es el río?")).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole("button", { name: "Volver a la presentación" }),
    )
    expect(
      screen.getByRole("heading", { name: "Razonamiento lógico" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Fin de la vista previa" }),
    ).not.toBeInTheDocument()

    await waitFor(() => {
      expect(getAssessmentTestDetail).toHaveBeenCalledWith("t-pub")
    })
  })

  it("hides back navigation on a psychometric test", async () => {
    getAssessmentTestDetail.mockResolvedValue(
      detail({
        kind: "psychometric",
        questions: [{ id: "q1", prompt: "Me siento con energía." }],
      }),
    )

    renderPreview()

    expect(
      await screen.findByText(
        "No hay respuestas correctas ni incorrectas. Responde con tu primera impresión.",
      ),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Comenzar" }))

    expect(screen.getByText("Me siento con energía.")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Anterior" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        "No hay respuestas correctas ni incorrectas. Responde con tu primera impresión.",
      ),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    expect(
      screen.getByRole("heading", { name: "Fin de la vista previa" }),
    ).toBeInTheDocument()
  })

  it("does not offer start when the evaluation has no questions", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail({ questions: [] }))

    renderPreview()

    expect(
      await screen.findByText("Esta evaluación aún no tiene preguntas."),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Comenzar" }),
    ).not.toBeInTheDocument()
  })
})
