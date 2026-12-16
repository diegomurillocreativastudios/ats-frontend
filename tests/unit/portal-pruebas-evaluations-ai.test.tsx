import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PruebasEvaluationsList } from "@/components/pruebas/evaluations/pruebas-evaluations-list"
import { PruebasEvaluationEditor } from "@/components/pruebas/evaluations/pruebas-evaluation-editor"
import { PortalPruebasNewAiScreen } from "@/components/pruebas/wizard/portal-pruebas-new-ai-screen"
import * as calendarApi from "@/lib/api/admin-interviews-calendar"
import * as wizardApi from "@/lib/api/recruiter-assessment-wizard"
import * as testsApi from "@/lib/api/recruiter-assessments-tests"
import * as companiesApi from "@/lib/api/recruiter-companies"
import { renderWithIntl } from "../helpers/render-with-intl"

const pushMock = vi.fn()
const replaceMock = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
}))

vi.mock("@/components/ui/Snackbar", () => ({
  default: ({ open, message }: { open?: boolean; message?: string }) =>
    open ? <div role="status">{message}</div> : null,
}))

vi.mock("@/lib/api/admin-interviews-calendar", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/admin-interviews-calendar")>()
  return { ...actual, fetchRecruiterVacancyOptions: vi.fn() }
})

vi.mock("@/lib/api/recruiter-companies", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-companies")>()
  return { ...actual, listRecruiterCompanies: vi.fn() }
})

vi.mock("@/lib/api/recruiter-assessments-tests", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessments-tests")>()
  return {
    ...actual,
    listAssessmentTests: vi.fn(),
    getAssessmentTestDetail: vi.fn(),
    listReusableQuestions: vi.fn(),
    regenerateAssessmentQuestion: vi.fn(),
  }
})

vi.mock("@/lib/api/recruiter-assessment-wizard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessment-wizard")>()
  return {
    ...actual,
    getWizardPrefill: vi.fn(),
    createWizardDraft: vi.fn(),
    getWizardDraft: vi.fn(),
    saveWizardDraft: vi.fn(),
  }
})

const calendarMocked = vi.mocked(calendarApi)
const testsMocked = vi.mocked(testsApi)
const wizardMocked = vi.mocked(wizardApi)
const companiesMocked = vi.mocked(companiesApi)

beforeEach(() => {
  vi.clearAllMocks()
  companiesMocked.listRecruiterCompanies.mockResolvedValue([{ id: "c-1", name: "Empresa Demo" }] as never)
  calendarMocked.fetchRecruiterVacancyOptions.mockResolvedValue([
    { id: "v-1", title: "Ingeniero de Datos", companyId: "c-1", companyName: "Empresa Demo", departmentName: "Tecnología", publicCode: "ID-01" },
    { id: "v-2", title: "Diseñador UX", companyId: "c-2", companyName: "Cliente Norte", departmentName: "Producto", publicCode: "DU-02" },
  ])
  testsMocked.listReusableQuestions.mockResolvedValue([])
  testsMocked.listAssessmentTests.mockResolvedValue([
    {
      id: "t-1",
      title: "SQL Técnico",
      description: "Desc",
      kind: "technical",
      lifecycleStatus: "draft",
      draftVersion: 1,
      createdAt: "2026-11-26T10:00:00Z",
      origin: "AiGenerated",
    },
  ])
})

describe("Portal Pruebas · Integración ATS-PR-003 (CA-P1, CA-P2, CA-P4)", () => {
  it("CAP1_EvaluationsListShowsNewWithAiAndVacancyPicker", async () => {
    let resolveVacancies!: (value: Awaited<ReturnType<typeof calendarApi.fetchRecruiterVacancyOptions>>) => void
    calendarMocked.fetchRecruiterVacancyOptions.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveVacancies = resolve
        }),
    )

    renderWithIntl(<PruebasEvaluationsList />)

    const newAiButton = await screen.findByRole("button", { name: /nueva con ia/i })
    fireEvent.click(newAiButton)

    expect(await screen.findByRole("dialog")).toBeInTheDocument()
    expect(await screen.findByText(/cargando vacantes/i)).toBeInTheDocument()

    resolveVacancies([
      { id: "v-1", title: "Ingeniero de Datos", companyId: "c-1", companyName: "Empresa Demo", departmentName: "Tecnología", publicCode: "ID-01" },
      { id: "v-2", title: "Diseñador UX", companyId: "c-2", companyName: "Cliente Norte", departmentName: "Producto", publicCode: "DU-02" },
    ])

    const searchInput = await screen.findByPlaceholderText(/buscar por puesto/i)
    fireEvent.change(searchInput, { target: { value: "Datos" } })
    expect(screen.queryByRole("option", { name: /diseñador ux/i })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("option", { name: /ingeniero de datos/i }))
    const continueButton = screen.getByRole("button", { name: /continuar al asistente/i })
    fireEvent.click(continueButton)

    expect(continueButton).toBeDisabled()
    expect(pushMock).toHaveBeenCalledWith("/portal-pruebas/evaluaciones/nueva-ia?vacancyId=v-1")
  })

  it("CAP1_EvaluationsListShowsOriginBadge", async () => {
    renderWithIntl(<PruebasEvaluationsList />)

    expect((await screen.findAllByText("SQL Técnico")).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/generada con ia/i).length).toBeGreaterThan(0)
  })

  it("CAP2_PortalPruebasNewAiRendersWizardWithinPruebas", async () => {
    wizardMocked.getWizardPrefill.mockResolvedValue({
      context: {
        name: "Ingeniero de Datos — Noviembre 2026",
        roleTitle: "Ingeniero de Datos",
        area: "TI",
        seniority: null,
        language: "es",
        requirements: "SQL",
        technicalSheet: null,
      },
      configuration: {
        competencies: [],
        allowedQuestionTypes: ["SingleChoice"],
        questionCount: 5,
        difficulty: "Medium",
        theoryPercent: 50,
        durationMinutes: 30,
        maxAttempts: 1,
        validityDays: 7,
        passingScorePercent: 60,
        shuffleQuestions: true,
        instructions: null,
        generationNotes: null,
      },
      application: { sendNow: false, autoAssign: false, autoAssignStageId: null },
    })
    wizardMocked.createWizardDraft.mockResolvedValue({
      id: "d-9",
      vacancyId: "v-1",
      status: "InProgress",
      currentStep: 1,
      config: await wizardMocked.getWizardPrefill("v-1"),
      stepErrors: {},
      assessmentTestId: null,
      generationRunId: null,
      updatedAtUtc: null,
    })

    renderWithIntl(<PortalPruebasNewAiScreen vacancyId="v-1" />)

    expect(await screen.findByRole("heading", { name: /para qué puesto/i })).toBeInTheDocument()
    expect(replaceMock).toHaveBeenCalledWith("/portal-pruebas/evaluaciones/nueva-ia?vacancyId=v-1&draft=d-9")
  })

  it("CAP4_EditorRegeneratesSingleQuestionWithAi", async () => {
    const baseDetail: testsApi.AssessmentTestDetailView = {
      test: {
        id: "t-1",
        title: "SQL Técnico",
        description: "Desc",
        kind: "technical",
        lifecycleStatus: "draft",
        draftVersion: 1,
        createdAt: "2026-11-26T10:00:00Z",
      },
      openDraft: {
        id: "v-1",
        testId: "t-1",
        versionNumber: 1,
        instructions: "Responde.",
        durationMinutes: 30,
        maxAttempts: 1,
        questionIds: ["q-1"],
      },
      versions: [],
      currentQuestions: [
        {
          id: "q-1",
          kind: "single_choice",
          prompt: "¿Qué cláusula filtra filas?",
          points: 2,
          options: [
            { id: "o-1", label: "WHERE" },
            { id: "o-2", label: "ORDER BY" },
          ],
          correctOptionId: "o-1",
        },
      ],
    }

    testsMocked.getAssessmentTestDetail.mockResolvedValue(baseDetail)
    testsMocked.regenerateAssessmentQuestion.mockResolvedValue({
      ...baseDetail,
      currentQuestions: [
        {
          ...baseDetail.currentQuestions[0],
          prompt: "¿Cuál comando ordena resultados?",
        },
      ],
    })

    renderWithIntl(<PruebasEvaluationEditor mode="edit" testId="t-1" />)

    await screen.findByDisplayValue("SQL Técnico")
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    fireEvent.change(await screen.findByLabelText(/instrucciones/i), { target: { value: "Responde." } })
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))

    expect(await screen.findByText("¿Qué cláusula filtra filas?")).toBeInTheDocument()
    const regenBtn = screen.getByRole("button", { name: /regenerar con ia/i })
    fireEvent.click(regenBtn)

    await waitFor(() => expect(testsMocked.regenerateAssessmentQuestion).toHaveBeenCalledWith("t-1", "q-1"))
    expect(await screen.findByText("¿Cuál comando ordena resultados?")).toBeInTheDocument()
  })
})
