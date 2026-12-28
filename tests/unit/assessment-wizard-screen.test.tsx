import { act, within, fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AssessmentWizardScreen } from "@/components/pruebas/wizard/assessment-wizard-screen"
import * as api from "@/lib/api/recruiter-assessment-wizard"
import * as testsApi from "@/lib/api/recruiter-assessments-tests"
import { renderWithIntl } from "../helpers/render-with-intl"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}))

vi.mock("@/lib/api/recruiter-assessment-wizard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessment-wizard")>()
  return {
    ...actual,
    getWizardPrefill: vi.fn(),
    createWizardDraft: vi.fn(),
    getWizardDraft: vi.fn(),
    getWizardSummary: vi.fn(),
    saveWizardDraft: vi.fn(),
    completeWizardStep: vi.fn(),
    confirmWizardDraft: vi.fn(),
    getWizardGenerationRun: vi.fn(),
    publishWizardDraft: vi.fn(),
    regenerateWizardQuestion: vi.fn(),
  }
})

vi.mock("@/lib/api/recruiter-assessments-tests", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessments-tests")>()
  return {
    ...actual,
    getAssessmentTestDetail: vi.fn(),
  }
})

vi.mock("@/lib/api/recruiter-companies", () => ({
  listRecruiterStages: vi.fn().mockResolvedValue([
    { id: "s-1", name: "Filtro", order: 1, orderIndex: 1, final: false, isHiredStage: false },
    { id: "s-3", name: "Entrevista técnica", order: 3, orderIndex: 3, final: false, isHiredStage: false },
    { id: "s-9", name: "Contratado", order: 9, orderIndex: 9, final: true, isHiredStage: true },
  ]),
}))

const mocked = vi.mocked(api)
const testsMocked = vi.mocked(testsApi)

const PREFILL = {
  context: {
    name: "Ingeniero de Datos — Noviembre 2026",
    roleTitle: "Ingeniero de Datos",
    area: "Tecnología",
    seniority: null,
    language: "es",
    requirements: "SQL, Python, Airflow",
    technicalSheet: null,
  },
  configuration: {
    competencies: [],
    allowedQuestionTypes: ["SingleChoice", "MultipleChoice", "TrueFalse"],
    questionCount: 10,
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
} satisfies api.WizardConfig

function draft(overrides: Partial<api.WizardDraft> = {}): api.WizardDraft {
  return {
    id: "d-1",
    vacancyId: "v-1",
    status: "InProgress",
    currentStep: 1,
    config: structuredClone(PREFILL),
    stepErrors: {},
    assessmentTestId: null,
    generationRunId: null,
    updatedAtUtc: "2026-11-26T10:00:00Z",
    ...overrides,
  }
}

function apiError(status: number, body: unknown) {
  return Object.assign(new Error("api"), { status, body })
}

function summary(overrides: Partial<api.WizardSummary> = {}): api.WizardSummary {
  return {
    draftId: "d-1",
    isConfirmed: false,
    configHash: "hash-v1",
    name: "Ingeniero de Datos — Noviembre 2026",
    roleTitle: "Ingeniero de Datos",
    area: "Tecnología",
    seniority: "Senior",
    language: "es",
    allowedQuestionTypes: ["SingleChoice", "MultipleChoice", "TrueFalse"],
    questionCount: 10,
    difficulty: "Medium",
    theoryPercent: 50,
    durationMinutes: 30,
    maxAttempts: 1,
    validityDays: 7,
    passingScorePercent: 60,
    shuffleQuestions: true,
    hasGenerationNotes: false,
    competencies: [
      {
        key: "sql",
        name: "SQL",
        weight: 60,
        questionCount: 6,
        theoryCount: 3,
        difficultyMix: { easyPercent: 10, mediumPercent: 40, hardPercent: 50 },
        difficultySource: "competency",
      },
      {
        key: "python",
        name: "Python",
        weight: 40,
        questionCount: 4,
        theoryCount: 2,
        difficultyMix: { easyPercent: 0, mediumPercent: 100, hardPercent: 0 },
        difficultySource: "global",
      },
    ],
    durationEstimate: null,
    suggestions: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocked.getWizardPrefill.mockResolvedValue(structuredClone(PREFILL))
  mocked.createWizardDraft.mockResolvedValue(draft())
  mocked.saveWizardDraft.mockImplementation(async (_id, config) => draft({ config }))
  mocked.getWizardSummary.mockResolvedValue(summary())
})

afterEach(() => vi.useRealTimers())

describe("AssessmentWizardScreen (ATS-PR-003 FE)", () => {
  it("CAF3_NewWizardCreatesDraftAndShowsVacancyDataEditable", async () => {
    const onDraftCreated = vi.fn()
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" onDraftCreated={onDraftCreated} />)

    await waitFor(() => expect(mocked.createWizardDraft).toHaveBeenCalledWith("v-1"))
    expect(onDraftCreated).toHaveBeenCalledWith("d-1")
    expect(await screen.findByRole("heading", { name: /desde la vacante/i })).toBeInTheDocument()
    const name = screen.getByLabelText(/nombre de la evaluación/i) as HTMLInputElement
    expect(name.value).toBe("Ingeniero de Datos — Noviembre 2026")
    expect(screen.queryByLabelText(/idioma de las preguntas/i)).not.toBeInTheDocument()
    fireEvent.change(name, { target: { value: "Datos Senior" } })
    expect(name.value).toBe("Datos Senior")
  })

  it("CAF4_HasNoPromptFieldAndInstructionsAreForTheCandidate", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 2 }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    expect(await screen.findByLabelText(/instrucciones para el candidato/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/prompt/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/prompt/i)).not.toBeInTheDocument()
  })

  it("CAF5_NextIsBlocked_WhenStepIsInvalid", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft())
    mocked.completeWizardStep.mockRejectedValue(
      apiError(400, {
        code: "wizard_step_invalid",
        errors: [{ field: "context.seniority", message: "Seniority must be Junior, Mid or Senior." }],
      }),
    )
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /siguiente/i }))

    const seniority = await screen.findByLabelText(/seniority/i)
    await waitFor(() => expect(seniority).toHaveAttribute("aria-invalid", "true"))
    expect(seniority).toHaveFocus()
    expect(screen.getByRole("heading", { name: /para qué puesto/i })).toBeInTheDocument()
  })

  it("CAF5_ShowsLocalizedFieldErrorInSpanish", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft())
    mocked.completeWizardStep.mockRejectedValue(
      apiError(400, {
        code: "wizard_step_invalid",
        errors: [{ field: "context.seniority", message: "Seniority must be Junior, Mid or Senior." }],
      }),
    )
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /siguiente/i }))

    expect(await screen.findByText(/elige un nivel de seniority/i)).toBeInTheDocument()
    expect(screen.queryByText("Seniority must be Junior, Mid or Senior.")).not.toBeInTheDocument()
  })

  it("CAF5_WeightsUseSlidersAndAlwaysAddUpTo100", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 2 }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    const sliders = (await screen.findAllByLabelText(/peso de/i)) as HTMLInputElement[]
    expect(sliders.every((slider) => slider.type === "range")).toBe(true)
    expect(screen.getAllByText(/de los requisitos/i).length).toBe(3)

    fireEvent.change(sliders[0], { target: { value: "60" } })
    const after = (screen.getAllByLabelText(/peso de/i) as HTMLInputElement[]).map((slider) => Number(slider.value))
    expect(after[0]).toBe(60)
    expect(after.reduce((sum, value) => sum + value, 0)).toBe(100)
    expect(screen.getAllByText(/≈ \d+ preguntas?/i).length).toBe(after.length)
  })

  it("CAF6_ChangesAreSavedToServerAfter800ms", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    mocked.getWizardDraft.mockResolvedValue(draft())
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    const name = (await screen.findByLabelText(/nombre de la evaluación/i)) as HTMLInputElement
    fireEvent.change(name, { target: { value: "Datos Senior" } })
    expect(mocked.saveWizardDraft).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(800)
    })
    await waitFor(() => expect(mocked.saveWizardDraft).toHaveBeenCalledTimes(1))
    expect(mocked.saveWizardDraft.mock.calls[0][1].context.name).toBe("Datos Senior")
    expect(await screen.findByText(/guardado/i)).toBeInTheDocument()
  })

  it("CAF6_ResumesDraftOnTheStepItWasLeftAt", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 2 }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    expect(await screen.findByRole("heading", { name: /qué debe medir/i })).toBeInTheDocument()
    expect(mocked.createWizardDraft).not.toHaveBeenCalled()
  })

  it("CAF7_GenerationUnavailableKeepsDraftAndExplainsIt", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 3 }))
    mocked.confirmWizardDraft.mockRejectedValue(apiError(502, { code: "generation_unavailable" }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /generar evaluación/i }))

    expect(await screen.findByText(/la generación con ia aún no está disponible/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /generar evaluación/i })).toBeEnabled()
  })

  it("GenerationIsAwaitedBeforePublishIsEnabled", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 3 }))
    mocked.confirmWizardDraft.mockResolvedValue({
      draft: draft({ status: "InProgress", currentStep: 3, generationRunId: "run-1" }),
      testId: "",
      generationRunId: "run-1",
    })
    mocked.getWizardGenerationRun.mockResolvedValue({ id: "run-1", status: "Running", assessmentTestId: null, error: null })
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /generar evaluación/i }))

    expect(await screen.findByText(/generando la prueba con ia/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /aprobar y publicar/i })).toBeDisabled()

    mocked.getWizardGenerationRun.mockResolvedValue({ id: "run-1", status: "Succeeded", assessmentTestId: "t-1", error: null })
    await waitFor(() => expect(screen.getByRole("button", { name: /aprobar y publicar/i })).toBeEnabled(), { timeout: 6000 })
    expect(testsMocked.getAssessmentTestDetail).toHaveBeenCalledWith("t-1")
  }, 10000)

  it("FailedGenerationShowsErrorAndRetriesConfirm", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 3 }))
    mocked.confirmWizardDraft.mockResolvedValue({
      draft: draft({ currentStep: 3, generationRunId: "run-1" }),
      testId: "",
      generationRunId: "run-1",
    })
    mocked.getWizardGenerationRun.mockResolvedValue({
      id: "run-1",
      status: "Failed",
      assessmentTestId: null,
      error: { code: "generation_timeout", message: "La generación tardó demasiado." },
    })
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /generar evaluación/i }))
    expect(await screen.findByText("La generación tardó demasiado.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /aprobar y publicar/i })).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: /reintentar/i }))
    await waitFor(() => expect(mocked.confirmWizardDraft).toHaveBeenCalledTimes(2))
  })

  it("DailyLimitOnConfirmIsExplained", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 3 }))
    mocked.confirmWizardDraft.mockRejectedValue(apiError(429, { code: "generation_daily_limit_reached" }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /generar evaluación/i }))
    expect(await screen.findByText(/límite diario/i)).toBeInTheDocument()
  })

  it("CAF8_PublishWithTemplateMovesToApplication", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ status: "Confirmed", currentStep: 3, assessmentTestId: "t-1" }))
    mocked.publishWizardDraft.mockResolvedValue({
      draft: draft({ status: "Published", currentStep: 3, assessmentTestId: "t-1" }),
      testId: "t-1",
      vacancyLinkId: "l-1",
      templateTestId: "tpl-1",
    })
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByLabelText(/guardar también como plantilla/i))
    fireEvent.click(screen.getByRole("button", { name: /aprobar y publicar/i }))

    await waitFor(() =>
      expect(mocked.publishWizardDraft).toHaveBeenCalledWith("d-1", expect.objectContaining({ saveAsTemplate: true })),
    )
    expect(await screen.findByRole("heading", { name: /enviar a candidatos/i })).toBeInTheDocument()
  })

  it("PublishWithInvalidAutoAssignStageShowsLocalizedErrorNextToSelector", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ status: "Confirmed", currentStep: 3, assessmentTestId: "t-1" }))
    mocked.publishWizardDraft.mockRejectedValue({
      status: 400,
      body: {
        code: "wizard_step_invalid",
        errors: [{ field: "application.autoAssignStageId", message: "Invalid stage" }],
      },
    })
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /aprobar y publicar/i }))

    expect(await screen.findByRole("heading", { name: /enviar a candidatos/i })).toBeInTheDocument()
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("La etapa elegida para el envío automático no es válida. Elige otra.")
    expect(screen.getByLabelText("Etapa de envío automático")).toHaveAttribute("aria-invalid", "true")
  })

  it("ApplicationStepSavesChosenAutoAssignStage", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    mocked.getWizardDraft.mockResolvedValue(draft({ status: "Published", currentStep: 3, assessmentTestId: "t-1" }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    const select = await screen.findByLabelText("Etapa de envío automático")
    await waitFor(() => expect(screen.getByRole("option", { name: "Entrevista técnica" })).toBeInTheDocument())
    expect(screen.queryByRole("option", { name: "Contratado" })).not.toBeInTheDocument()
    fireEvent.change(select, { target: { value: "s-3" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    await waitFor(() =>
      expect(mocked.saveWizardDraft).toHaveBeenCalledWith(
        "d-1",
        expect.objectContaining({
          application: expect.objectContaining({ autoAssign: true, autoAssignStageId: "s-3" }),
        }),
      ),
    )
  })

  it("CAF8_ReviewStepShowsInlinePreviewAndRegeneratesSingleQuestion", async () => {
    const baseDetail: testsApi.AssessmentTestDetailView = {
      test: {
        id: "t-1",
        title: "SQL Senior",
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
        instructions: "Responde con calma.",
        durationMinutes: 30,
        maxAttempts: 1,
        questionIds: ["q-1", "q-2"],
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
        {
          id: "q-2",
          kind: "true_false",
          prompt: "Un índice acelera lecturas.",
          points: 1,
          correct: true,
        },
      ],
    }

    mocked.getWizardDraft.mockResolvedValue(draft({ status: "Confirmed", currentStep: 3, assessmentTestId: "t-1" }))
    testsMocked.getAssessmentTestDetail.mockResolvedValue(baseDetail)
    mocked.regenerateWizardQuestion.mockResolvedValue({
      ...baseDetail,
      currentQuestions: [
        { ...baseDetail.currentQuestions[0], prompt: "¿Cuál comando ordena filas?" },
        baseDetail.currentQuestions[1],
      ],
    })

    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    expect(await screen.findByText("¿Qué cláusula filtra filas?")).toBeInTheDocument()
    expect(screen.getByText("Un índice acelera lecturas.")).toBeInTheDocument()

    const regenButtons = screen.getAllByRole("button", { name: /regenerar con ia/i })
    expect(regenButtons).toHaveLength(2)
    expect(screen.getAllByRole("button", { name: /editar manualmente/i })).toHaveLength(2)

    fireEvent.click(regenButtons[0])

    await waitFor(() => expect(mocked.regenerateWizardQuestion).toHaveBeenCalledWith("d-1", "q-1"))
    expect(await screen.findByText("¿Cuál comando ordena filas?")).toBeInTheDocument()
    expect(screen.getByText("Un índice acelera lecturas.")).toBeInTheDocument()
  })

  it("CAF12_ErrorsAreAnnouncedPolitely", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 3 }))
    mocked.confirmWizardDraft.mockRejectedValue(apiError(502, { code: "generation_failed" }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /generar evaluación/i }))

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/no se pudo generar/i)
  })

  it("T2780_SummarySeparatesChosenFromSuggestions_AndReloadsOnStaleHash", async () => {
    mocked.getWizardDraft.mockResolvedValue(draft({ currentStep: 3 }))
    mocked.getWizardSummary
      .mockResolvedValueOnce(
        summary({
          configHash: "hash-stale",
          hasGenerationNotes: true,
          suggestions: [
            {
              code: "missing_competency",
              message: "La vacante requiere Docker.",
              field: "configuration.competencies",
              value: "Docker",
              source: "system",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(summary({ configHash: "hash-fresh", suggestions: [] }))
    mocked.confirmWizardDraft.mockRejectedValueOnce(apiError(409, { code: "wizard_summary_stale" }))

    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    expect(await screen.findByText(/sugerencias del sistema/i)).toBeInTheDocument()
    expect(screen.getByText(/lo que elegiste/i)).toBeInTheDocument()
    expect(screen.getByText(/la vacante requiere docker/i)).toBeInTheDocument()
    expect(screen.getByText(/incluye notas privadas para la ia/i)).toBeInTheDocument()
    expect(screen.getByText("3T / 3P")).toBeInTheDocument()
    expect(screen.getByText("Propia")).toBeInTheDocument()
    expect(screen.getByText("Global")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /generar evaluación/i }))

    await waitFor(() => expect(mocked.confirmWizardDraft).toHaveBeenCalledWith("d-1", "hash-stale"))
    expect(await screen.findByRole("alert")).toHaveTextContent(/configuración del borrador cambió/i)
    await waitFor(() => expect(mocked.getWizardSummary).toHaveBeenCalledTimes(2))
  })
})

describe("AssessmentWizardScreen (ATS-PR-004 FE)", () => {
  const twoCompetencies = [
    { key: "sql", name: "SQL", weight: 60 },
    { key: "python", name: "Python", weight: 40 },
  ]

  function stepTwo(configuration: Partial<api.WizardConfig["configuration"]> = {}) {
    const d = draft({ currentStep: 2 })
    d.config.configuration = { ...d.config.configuration, competencies: twoCompetencies, ...configuration }
    return d
  }

  it("CAF1_StepTwoShowsNotesWithCounter", async () => {
    mocked.getWizardDraft.mockResolvedValue(stepTwo({ generationNotes: "Enfócate en SQL" }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    const notes = (await screen.findByLabelText(/indicaciones para generar las preguntas/i)) as HTMLTextAreaElement
    expect(notes.value).toBe("Enfócate en SQL")
    expect(notes).toHaveAttribute("maxLength", "1000")
    expect(screen.getByText("15 / 1000")).toBeInTheDocument()

    fireEvent.change(notes, { target: { value: "SQL" } })
    expect(screen.getByText("3 / 1000")).toBeInTheDocument()
  })

  it("CAF2_NotesAreVisibleAndCandidateInstructionsStayInMoreOptions", async () => {
    mocked.getWizardDraft.mockResolvedValue(stepTwo({ instructions: "Lee con calma.", generationNotes: "SQL avanzado" }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    const notes = (await screen.findByLabelText(/indicaciones para generar las preguntas/i)) as HTMLTextAreaElement
    expect(notes.closest("details")).toBeNull()
    expect(screen.getByText(/el candidato no las ve/i)).toBeInTheDocument()
    const instructions = screen.getByLabelText(/instrucciones para el candidato/i) as HTMLTextAreaElement
    expect(instructions.closest("details")).not.toBeNull()
    expect(instructions.value).toBe("Lee con calma.")
    expect(notes.value).toBe("SQL avanzado")
    expect(screen.getByText(/nota mínima, orden e instrucciones para el candidato/i)).toBeInTheDocument()
  })

  it("CAF3_ShowsBackendErrorUnderNotes", async () => {
    mocked.getWizardDraft.mockResolvedValue(stepTwo())
    mocked.completeWizardStep.mockRejectedValue(
      apiError(400, {
        code: "wizard_step_invalid",
        errors: [{ field: "configuration.generationNotes", message: "Generation notes must be at most 1000 characters." }],
      }),
    )
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /siguiente: dificultad/i }))
    fireEvent.click(await screen.findByRole("button", { name: /siguiente: resumen/i }))

    // El error pertenece a "Competencias": el asistente vuelve allí para mostrarlo.
    const notes = await screen.findByLabelText(/indicaciones para generar las preguntas/i)
    await waitFor(() => expect(notes).toHaveAttribute("aria-invalid", "true"))
    expect(screen.getByText(/las indicaciones no pueden superar 1000 caracteres/i)).toBeInTheDocument()
  })

  it("CAF4_StepTwoShowsMinimumError", async () => {
    mocked.getWizardDraft.mockResolvedValue(stepTwo({ questionCount: 1 }))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    expect(await screen.findByText("Pon al menos 2: una por competencia.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    expect(mocked.completeWizardStep).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(/cantidad de preguntas/i), { target: { value: "2" } })
    await waitFor(() => expect(screen.queryByText("Pon al menos 2: una por competencia.")).not.toBeInTheDocument())
  })

  function reviewDetail(questionCount: number): testsApi.AssessmentTestDetailView {
    return {
      test: { id: "t-1", title: "SQL", description: "", kind: "technical", lifecycleStatus: "draft", draftVersion: 1, createdAt: "2026-11-26T10:00:00Z" },
      openDraft: { id: "v-1", testId: "t-1", versionNumber: 1, instructions: "", durationMinutes: 30, maxAttempts: 1, questionIds: [] },
      versions: [],
      currentQuestions: Array.from({ length: questionCount }, (_, i) => ({
        id: `q-${i + 1}`,
        kind: "true_false" as const,
        prompt: `Afirmación ${i + 1}`,
        points: 1,
        correct: true,
      })),
    }
  }

  it("CAF5_ReviewShowsGeneratedOfRequested", async () => {
    const confirmed = draft({ status: "Confirmed", currentStep: 3, assessmentTestId: "t-1" })
    confirmed.config.configuration.questionCount = 10
    mocked.getWizardDraft.mockResolvedValue(confirmed)
    testsMocked.getAssessmentTestDetail.mockResolvedValue(reviewDetail(9))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    expect(await screen.findByText(/se generaron 9 de 10 preguntas/i)).toBeInTheDocument()
    expect(screen.getByText(/^9 preguntas/)).toBeInTheDocument()
  })

  it("CAF5_NoNotice_WhenEveryQuestionWasGenerated", async () => {
    const confirmed = draft({ status: "Confirmed", currentStep: 3, assessmentTestId: "t-1" })
    confirmed.config.configuration.questionCount = 2
    mocked.getWizardDraft.mockResolvedValue(confirmed)
    testsMocked.getAssessmentTestDetail.mockResolvedValue(reviewDetail(2))
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    expect(await screen.findByText("Afirmación 2")).toBeInTheDocument()
    expect(screen.queryByText(/se generaron \d+ de/i)).not.toBeInTheDocument()
  })

  it("PR006_CustomizesCompetencyDifficultyMixWithAutoBalancedSliders", async () => {
    mocked.getWizardDraft.mockResolvedValue(stepTwo())
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /siguiente: dificultad/i }))
    const sqlDifficulty = await screen.findByRole("radiogroup", { name: /dificultad de sql/i })
    expect(within(sqlDifficulty).getByRole("radio", { name: /como la general/i })).toHaveAttribute("aria-checked", "true")
    fireEvent.click(within(sqlDifficulty).getByRole("radio", { name: /mezcla/i }))

    const levels = () =>
      [/porcentaje básica de sql/i, /porcentaje media de sql/i, /porcentaje avanzada de sql/i].map(
        (label) => screen.getByLabelText(label) as HTMLInputElement,
      )
    expect(levels().every((slider) => slider.type === "range")).toBe(true)

    fireEvent.change(levels()[1], { target: { value: "80" } })
    const values = levels().map((slider) => Number(slider.value))
    expect(values[1]).toBe(80)
    expect(values.reduce((sum, value) => sum + value, 0)).toBe(100)

    fireEvent.click(within(sqlDifficulty).getByRole("radio", { name: /como la general/i }))
    expect(screen.queryByLabelText(/porcentaje media de sql/i)).not.toBeInTheDocument()
  })

  it("PR006_BlocksAStoredDifficultyMixThatDoesNotAddUpTo100", async () => {
    const [first, ...rest] = twoCompetencies
    mocked.getWizardDraft.mockResolvedValue(
      stepTwo({ competencies: [{ ...first, difficultyMix: { easyPercent: 0, mediumPercent: 30, hardPercent: 0 } }, ...rest] }),
    )
    renderWithIntl(<AssessmentWizardScreen vacancyId="v-1" draftId="d-1" />)

    fireEvent.click(await screen.findByRole("button", { name: /siguiente: dificultad/i }))
    fireEvent.click(await screen.findByRole("button", { name: /siguiente: resumen/i }))
    expect(mocked.completeWizardStep).not.toHaveBeenCalled()
  })
})
