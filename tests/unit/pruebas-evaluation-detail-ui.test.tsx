import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasEvaluationDetail } from "@/components/pruebas/evaluations/pruebas-evaluation-detail"
import esMessages from "@/messages/es.json"

const getAssessmentTestDetail = vi.fn()
const getAssessmentVersionSnapshot = vi.fn()
const listAssessmentTestLinks = vi.fn()

vi.mock("@/lib/api/recruiter-assessments-links", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-links")
  >("@/lib/api/recruiter-assessments-links")
  return {
    ...actual,
    listAssessmentTestLinks: (...args: unknown[]) =>
      listAssessmentTestLinks(...args),
  }
})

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

function linkRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "link-1",
    testVersionId: "v1",
    testId: "t-pub",
    testTitle: "Razonamiento lógico",
    versionNumber: 2,
    vacancyId: "vac-1",
    vacancyTitle: "React Senior",
    companyId: "co-1",
    companyName: "Creativa",
    active: true,
    linkedAt: "2026-11-18T19:42:45.3057124Z",
    ...overrides,
  }
}

beforeEach(() => {
  getAssessmentTestDetail.mockReset()
  getAssessmentVersionSnapshot.mockReset()
  listAssessmentTestLinks.mockReset()
  listAssessmentTestLinks.mockResolvedValue([])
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

  it("lista los vínculos de todas las versiones, activos e inactivos", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail("published"))
    listAssessmentTestLinks.mockResolvedValue([
      linkRow(),
      linkRow({
        id: "link-2",
        versionNumber: 1,
        vacancyId: "vac-2",
        vacancyTitle: "Frontend Dev",
        active: false,
      }),
    ])

    renderDetail()

    const heading = await screen.findByRole("heading", {
      name: "Vínculos con vacantes",
    })
    const section = heading.closest("section") as HTMLElement
    const rows = await within(section).findAllByRole("listitem")
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText("React Senior")).toBeInTheDocument()
    expect(within(rows[0]!).getByText("Activo")).toBeInTheDocument()
    expect(within(rows[0]!).getByText(/Versión 2/)).toBeInTheDocument()
    expect(within(rows[0]!).getByText(/Creativa/)).toBeInTheDocument()
    expect(within(rows[1]!).getByText("Frontend Dev")).toBeInTheDocument()
    expect(within(rows[1]!).getByText("Inactivo")).toBeInTheDocument()
    expect(within(rows[1]!).getByText(/Versión 1/)).toBeInTheDocument()
    expect(
      within(section).queryByText("No hay vacantes vinculadas aquí."),
    ).not.toBeInTheDocument()
    expect(listAssessmentTestLinks).toHaveBeenCalledWith("t-pub")
  })

  it("mantiene el estado vacío y el CTA cuando no hay vínculos", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail("published"))

    renderDetail()

    expect(
      await screen.findByText("No hay vacantes vinculadas aquí."),
    ).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Vincular vacante" })).toHaveLength(
      2,
    )
  })

  it("pinta la evaluación sin esperar los vínculos", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail("published"))
    listAssessmentTestLinks.mockReturnValue(new Promise(() => {}))

    renderDetail()

    expect(
      await screen.findByRole("heading", { name: "Razonamiento lógico" }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Vínculos con vacantes" }),
    ).toBeInTheDocument()
    expect(
      screen.getByText("Cargando vínculos…", { selector: "p" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText("No hay vacantes vinculadas aquí."),
    ).not.toBeInTheDocument()
  })

  it("un fallo de vínculos no tumba la evaluación y permite reintentar", async () => {
    getAssessmentTestDetail.mockResolvedValue(detail("published"))
    listAssessmentTestLinks.mockRejectedValueOnce(new Error("network"))
    listAssessmentTestLinks.mockResolvedValueOnce([linkRow()])

    renderDetail()

    expect(
      await screen.findByRole("heading", { name: "Razonamiento lógico" }),
    ).toBeInTheDocument()
    const alert = await screen.findByRole("alert")
    expect(
      within(alert).getByText("No se pudieron cargar los vínculos"),
    ).toBeInTheDocument()
    expect(
      screen.queryByText("No hay vacantes vinculadas aquí."),
    ).not.toBeInTheDocument()

    fireEvent.click(within(alert).getByRole("button", { name: "Reintentar" }))

    expect(await screen.findByText("React Senior")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(listAssessmentTestLinks).toHaveBeenCalledTimes(2)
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
