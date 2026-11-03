import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasEvaluationDetail } from "@/components/pruebas/evaluations/pruebas-evaluation-detail"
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

function renderDetail() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PruebasEvaluationDetail testId="t-pub" />
    </NextIntlClientProvider>,
  )
}

function detail(lifecycleStatus: "published" | "draft" | "archived") {
  const isDraft = lifecycleStatus === "draft"
  return {
    test: {
      id: "t-pub",
      title: "Razonamiento lógico",
      description: "Desc",
      kind: "technical" as const,
      lifecycleStatus,
      draftVersion: 1,
      createdAt: "2026-09-01T00:00:00Z",
    },
    openDraft: null,
    versions: [
      {
        id: "v1",
        testId: "t-pub",
        versionNumber: 2,
        instructions: "Lee con calma.",
        durationMinutes: 45,
        maxAttempts: 1,
        ...(isDraft ? {} : { publishedAt: "2026-09-01T00:00:00Z" }),
        questionIds: ["q1"],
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
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("PruebasEvaluationDetail", () => {
  it("hides create-draft on a published evaluation and keeps the other actions", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail("published"))

    renderDetail()

    expect(
      await screen.findByRole("heading", { name: "Razonamiento lógico" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: "Editar y crear borrador" }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Ver versiones" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Vista previa" })).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Vincular vacante" })).toHaveLength(
      2,
    )
    expect(screen.getByText("Lee con calma.")).toHaveClass("font-serif")
    expect(
      screen.getByText("1 de septiembre de 2026 a las 00:00"),
    ).toBeInTheDocument()
    expect(screen.getByText("1 preguntas")).toBeInTheDocument()
    expect(screen.getByText("2")).toBeInTheDocument()
    expect(getAssessmentVersionSnapshot).not.toHaveBeenCalled()
  })

  it("shows snapshot prompts when the published detail has no question bodies", async () => {
    getAssessmentTestDetail.mockResolvedValue({
      ...detail("published"),
      currentQuestions: [],
    })
    getAssessmentVersionSnapshot.mockResolvedValue({
      version: { id: "v1" },
      questions: detail("published").currentQuestions,
    })

    renderDetail()

    expect(await screen.findByText("¿Cuál es la capital?")).toBeInTheDocument()
    expect(
      screen.queryByText("Esta versión no tiene preguntas."),
    ).not.toBeInTheDocument()
    expect(getAssessmentVersionSnapshot).toHaveBeenCalledWith("t-pub", "v1")
  })

  it("keeps edit draft as the filled action on a draft", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail("draft"))

    renderDetail()

    const edit = await screen.findByRole("link", { name: "Editar borrador" })
    expect(edit).toHaveClass("bg-vo-purple")
    expect(
      screen.queryByRole("link", { name: "Editar y crear borrador" }),
    ).not.toBeInTheDocument()
    expect(screen.getAllByText("Borrador")).toHaveLength(2)
    expect(
      screen.getByTitle("Solo las evaluaciones publicadas se pueden vincular."),
    ).toBeInTheDocument()
  })

  it("offers neither edit action on an archived evaluation", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail("archived"))

    renderDetail()

    expect(
      await screen.findByRole("heading", { name: "Razonamiento lógico" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: "Editar y crear borrador" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: "Editar borrador" }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByTitle("Solo las evaluaciones publicadas se pueden vincular."),
    ).toBeInTheDocument()
  })
})
