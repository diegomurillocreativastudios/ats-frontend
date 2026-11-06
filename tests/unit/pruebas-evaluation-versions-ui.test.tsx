import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasEvaluationVersions } from "@/components/pruebas/evaluations/pruebas-evaluation-versions"
import { formatMockDate } from "@/lib/pruebas/formatters"
import esMessages from "@/messages/es.json"

const getAssessmentTestDetail = vi.fn()
const getAssessmentVersionSnapshot = vi.fn()

vi.mock("@/lib/api/recruiter-assessments-tests", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-tests")
  >("@/lib/api/recruiter-assessments-tests")
  return {
    ...actual,
    getAssessmentTestDetail: (...args: unknown[]) =>
      getAssessmentTestDetail(...args),
    getAssessmentVersionSnapshot: (...args: unknown[]) =>
      getAssessmentVersionSnapshot(...args),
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

const publishedAt = "2026-10-29T13:45:00.000Z"

function renderVersions() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PruebasEvaluationVersions testId="t-pub" />
    </NextIntlClientProvider>,
  )
}

function detail() {
  return {
    test: {
      id: "t-pub",
      title: "Prueba 2",
      description: "Desc",
      kind: "technical" as const,
      lifecycleStatus: "published" as const,
      draftVersion: 2,
      createdAt: "2026-09-01T00:00:00Z",
    },
    openDraft: {
      id: "draft-1",
      testId: "t-pub",
      versionNumber: 2,
      instructions: "Lee con calma.",
      durationMinutes: 45,
      maxAttempts: 1,
      questionIds: ["q1"],
    },
    versions: [
      {
        id: "draft-1",
        testId: "t-pub",
        versionNumber: 2,
        instructions: "Lee con calma.",
        durationMinutes: 45,
        maxAttempts: 1,
        questionIds: ["q1"],
      },
      {
        id: "v1",
        testId: "t-pub",
        versionNumber: 1,
        instructions: "Versión congelada.",
        durationMinutes: 30,
        maxAttempts: 2,
        publishedAt,
        questionIds: ["q2"],
      },
    ],
    currentQuestions: [
      {
        id: "q1",
        kind: "single_choice" as const,
        prompt: "¿Cuál es la capital?",
        options: [
          { id: "a", label: "Madrid" },
          { id: "b", label: "Lima" },
        ],
        correctOptionId: "a",
        points: 5,
      },
    ],
  }
}

beforeEach(() => {
  getAssessmentTestDetail.mockReset()
  getAssessmentVersionSnapshot.mockReset()
  getAssessmentVersionSnapshot.mockResolvedValue({
    version: {
      id: "v1",
      testId: "t-pub",
      versionNumber: 1,
      instructions: "Versión congelada.",
      durationMinutes: 30,
      maxAttempts: 2,
      publishedAt,
      questionIds: ["q2"],
    },
    questions: [
      {
        id: "q2",
        kind: "open" as const,
        prompt: "Describe el algoritmo.",
        maxPoints: 8,
      },
    ],
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("PruebasEvaluationVersions", () => {
  it("shows the evaluation title, an unpublished draft, and the published date", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail())

    renderVersions()

    expect(
      await screen.findByRole("heading", { name: "Prueba 2" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Versiones: Prueba 2" }),
    ).not.toBeInTheDocument()
    expect(screen.getAllByText("Sin publicar")).toHaveLength(1)
    expect(
      screen.getByText(
        `Publicada ${formatMockDate(publishedAt, "es")}`,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText("45 min")).toBeInTheDocument()
    expect(await screen.findByText("¿Cuál es la capital?")).toBeInTheDocument()
    expect(screen.getByText("Lee con calma.")).toHaveClass("font-serif")
    expect(getAssessmentVersionSnapshot).not.toHaveBeenCalled()
  })

  it("loads the published snapshot when that version is selected", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail())

    renderVersions()

    expect(
      await screen.findByText("¿Cuál es la capital?"),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /Versión 1/ }))

    expect(
      await screen.findByText("Describe el algoritmo."),
    ).toBeInTheDocument()
    expect(screen.getByText("30 min")).toBeInTheDocument()
    expect(
      screen.getByText("Esta versión publicada no se puede editar aquí."),
    ).toBeInTheDocument()
    expect(screen.queryByText("¿Cuál es la capital?")).not.toBeInTheDocument()
  })
})
