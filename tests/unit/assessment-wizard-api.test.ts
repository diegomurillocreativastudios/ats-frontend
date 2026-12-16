import { beforeEach, describe, expect, it, vi } from "vitest"

import { apiClient } from "@/lib/api"
import {
  completeWizardStep,
  confirmWizardDraft,
  createWizardDraft,
  discardWizardDraft,
  getVacancyAssessmentTab,
  getWizardDraft,
  getWizardErrorCode,
  getWizardFieldErrors,
  getWizardGenerationRun,
  getWizardSummary,
  linkIpipAssessment,
  publishWizardDraft,
  saveWizardDraft,
} from "@/lib/api/recruiter-assessment-wizard"

vi.mock("@/lib/api", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const get = apiClient.get as ReturnType<typeof vi.fn>
const post = apiClient.post as ReturnType<typeof vi.fn>
const put = apiClient.put as ReturnType<typeof vi.fn>
const del = apiClient.delete as ReturnType<typeof vi.fn>

const DRAFT = {
  id: "d-1",
  vacancyId: "v-1",
  status: "InProgress",
  currentStep: 2,
  config: {
    context: { name: "Ingeniero de Datos — Noviembre 2026", roleTitle: "Ingeniero de Datos", seniority: "Senior", language: "es" },
    configuration: { competencies: [{ key: "sql", name: "SQL", weight: 100 }], allowedQuestionTypes: ["SingleChoice"], questionCount: 10 },
    application: { sendNow: false, autoAssign: false, autoAssignStageId: null },
  },
  stepErrors: { "2": [{ field: "configuration.durationMinutes", message: "Must be between 1 and 240." }] },
  assessmentTestId: null,
  generationRunId: null,
  updatedAtUtc: "2026-11-26T10:00:00Z",
  updatedByUserId: "u-1",
}

function apiError(status: number, body: unknown) {
  return Object.assign(new Error("api"), { status, body })
}

describe("recruiter-assessment-wizard API (ATS-PR-003 FE)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("CAF6_CreatesDraftForVacancyAndNormalizesIt", async () => {
    post.mockResolvedValueOnce(DRAFT)
    const draft = await createWizardDraft("v-1")
    expect(post).toHaveBeenCalledWith("/api/recruiter/vacancies/v-1/assessment-wizard/drafts", {})
    expect(draft.id).toBe("d-1")
    expect(draft.status).toBe("InProgress")
    expect(draft.currentStep).toBe(2)
    expect(draft.config.context.seniority).toBe("Senior")
    expect(draft.stepErrors[2][0].field).toBe("configuration.durationMinutes")
  })

  it("CAF6_SavesWholeConfigWithPut", async () => {
    put.mockResolvedValueOnce(DRAFT)
    await saveWizardDraft("d-1", DRAFT.config as never)
    expect(put).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1", DRAFT.config)
  })

  it("normalizes application.autoAssignStageId from the draft (null when absent)", async () => {
    get.mockResolvedValueOnce({ ...DRAFT, config: { ...DRAFT.config, application: { sendNow: false, autoAssign: true, autoAssignStageId: "s-3" } } })
    expect((await getWizardDraft("d-1")).config.application).toEqual({ sendNow: false, autoAssign: true, autoAssignStageId: "s-3" })
    get.mockResolvedValueOnce({ ...DRAFT, config: { ...DRAFT.config, application: { autoAssign: true } } })
    expect((await getWizardDraft("d-1")).config.application.autoAssignStageId).toBeNull()
  })

  it("CAF6_ReadsDraftById", async () => {
    get.mockResolvedValueOnce(DRAFT)
    await getWizardDraft("d-1")
    expect(get).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1")
  })

  it("CAF5_CompletesStepAndExposesFieldErrors", async () => {
    post.mockResolvedValueOnce(DRAFT)
    await completeWizardStep("d-1", 1)
    expect(post).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1/steps/1/complete", {})

    const error = apiError(400, {
      code: "wizard_step_invalid",
      errors: [{ field: "context.seniority", message: "Seniority must be Junior, Mid or Senior." }],
    })
    expect(getWizardErrorCode(error)).toBe("wizard_step_invalid")
    expect(getWizardFieldErrors(error)).toEqual([
      { field: "context.seniority", message: "Seniority must be Junior, Mid or Senior." },
    ])
  })

  it("CAF7_ConfirmReturnsTestAndGenerationErrorsAreRecognized", async () => {
    post.mockResolvedValueOnce({ draft: { ...DRAFT, status: "Confirmed", assessmentTestId: "t-1" }, test: { id: "t-1", title: "X", type: "Technical", status: "Draft", versions: [] } })
    const result = await confirmWizardDraft("d-1")
    expect(post).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1/confirm", {})
    expect(result.draft.status).toBe("Confirmed")
    expect(result.testId).toBe("t-1")

    expect(getWizardErrorCode(apiError(502, { code: "generation_unavailable" }))).toBe("generation_unavailable")
    expect(getWizardErrorCode(apiError(502, { code: "generation_failed" }))).toBe("generation_failed")
  })

  it("CAF8_PublishSendsTemplateChoice", async () => {
    post.mockResolvedValueOnce({ draft: { ...DRAFT, status: "Published" }, test: { id: "t-1" }, vacancyLinkId: "l-1", templateTestId: "tpl-1" })
    const result = await publishWizardDraft("d-1", { saveAsTemplate: true, templateTitle: "Datos Senior" })
    expect(post).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1/publish", { saveAsTemplate: true, templateTitle: "Datos Senior" })
    expect(result.vacancyLinkId).toBe("l-1")
    expect(result.templateTestId).toBe("tpl-1")
  })

  it("CAF2_DiscardsDraft", async () => {
    del.mockResolvedValueOnce(undefined)
    await discardWizardDraft("d-1")
    expect(del).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1")
  })

  it("CAF9_LinksIpipAndRecognizesItsErrors", async () => {
    post.mockResolvedValueOnce({ test: { id: "t-2" }, vacancyLinkId: "l-2" })
    await linkIpipAssessment("v-1", "tpl-1")
    expect(post).toHaveBeenCalledWith("/api/recruiter/vacancies/v-1/assessments/ipip", { catalogTemplateId: "tpl-1" })
    post.mockResolvedValueOnce({ test: { id: "t-3" }, vacancyLinkId: "l-3" })
    await linkIpipAssessment("v-1", "tpl-1", "  Prueba Devops ")
    expect(post).toHaveBeenLastCalledWith("/api/recruiter/vacancies/v-1/assessments/ipip", {
      catalogTemplateId: "tpl-1",
      title: "Prueba Devops",
    })
    expect(getWizardErrorCode(apiError(409, { code: "ipip_unavailable" }))).toBe("ipip_unavailable")
    expect(getWizardErrorCode(apiError(409, { code: "ipip_already_linked" }))).toBe("ipip_already_linked")
  })

  it("CAF2_ReadsVacancyTab", async () => {
    get.mockResolvedValueOnce({
      tests: [{ testId: "t-1", title: "SQL", type: "Technical", origin: "AiGenerated", status: "Published", versionNumber: 1, linkId: "l-1", linkActive: true }],
      drafts: [{ draftId: "d-1", name: "Borrador", currentStep: 2, status: "InProgress", updatedAtUtc: "2026-11-26T10:00:00Z" }],
    })
    const tab = await getVacancyAssessmentTab("v-1")
    expect(get).toHaveBeenCalledWith("/api/recruiter/vacancies/v-1/assessment-tab")
    expect(tab.tests[0]).toMatchObject({ testId: "t-1", origin: "AiGenerated", linkActive: true })
    expect(tab.drafts[0]).toMatchObject({ draftId: "d-1", currentStep: 2 })
  })

  it("normalizes auto-assign stage fields of the vacancy tab tests", async () => {
    get.mockResolvedValueOnce({
      tests: [
        {
          testId: "t-1", title: "SQL", type: "Technical", origin: "Manual", status: "Published", versionNumber: 1,
          linkId: "l-1", linkActive: true, autoAssign: true, autoAssignStageId: "s-3",
          effectiveAutoAssignStage: { id: "s-3", name: "Entrevista técnica" },
        },
        { testId: "t-2", title: "B", linkId: "l-2", linkActive: true, autoAssign: true },
      ],
      drafts: [],
    })
    const tab = await getVacancyAssessmentTab("v-1")
    expect(tab.tests[0]).toMatchObject({ autoAssignStageId: "s-3", effectiveAutoAssignStage: { id: "s-3", name: "Entrevista técnica" } })
    expect(tab.tests[1]).toMatchObject({ autoAssignStageId: null, effectiveAutoAssignStage: null })
  })

  it("T2780_FetchesAndNormalizesSummary_AndSendsConfigHashOnConfirm", async () => {
    get.mockResolvedValueOnce({
      draftId: "d-1",
      isConfirmed: false,
      configHash: "abc123",
      name: "Backend .NET",
      roleTitle: "Backend Engineer",
      area: "Engineering",
      seniority: "Senior",
      language: "es",
      allowedQuestionTypes: ["SingleChoice"],
      questionCount: 10,
      difficulty: "Medium",
      theoryPercent: 40,
      durationMinutes: 30,
      maxAttempts: 1,
      validityDays: 7,
      passingScorePercent: 60,
      shuffleQuestions: true,
      hasGenerationNotes: true,
      competencies: [
        {
          key: "sql",
          name: "SQL",
          weight: 100,
          questionCount: 10,
          theoryCount: 4,
          difficultyMix: { easyPercent: 20, mediumPercent: 50, hardPercent: 30 },
          difficultySource: "competency",
        },
      ],
      durationEstimate: { estimatedMinutes: 15, configuredMinutes: 30, maxMinutes: 120, warnings: [] },
      suggestions: [
        {
          code: "missing_competency",
          message: "La vacante requiere Docker.",
          field: "configuration.competencies",
          value: "Docker",
          source: "system",
        },
      ],
    })

    const summary = await getWizardSummary("d-1")
    expect(get).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1/summary")
    expect(summary.configHash).toBe("abc123")
    expect(summary.hasGenerationNotes).toBe(true)
    expect(summary.competencies[0]).toMatchObject({
      key: "sql",
      questionCount: 10,
      theoryCount: 4,
      difficultySource: "competency",
    })
    expect(summary.suggestions[0]).toMatchObject({ code: "missing_competency", source: "system", value: "Docker" })

    post.mockResolvedValueOnce({ draft: { ...DRAFT, status: "Confirmed" }, generationRunId: "r-1" })
    await confirmWizardDraft("d-1", "abc123")
    expect(post).toHaveBeenCalledWith("/api/recruiter/assessment-wizard/drafts/d-1/confirm", { configHash: "abc123" })
    expect(getWizardErrorCode(apiError(409, { code: "wizard_summary_stale" }))).toBe("wizard_summary_stale")
  })
})

describe("recruiter-assessment-wizard generation run", () => {
  beforeEach(() => vi.clearAllMocks())

  it("ConfirmExposesGenerationRunIdAndRunIsNormalized", async () => {
    post.mockResolvedValueOnce({ draft: { ...DRAFT }, generationRunId: "run-1" })
    expect((await confirmWizardDraft("d-1")).generationRunId).toBe("run-1")

    get.mockResolvedValueOnce({ id: "run-1", status: "Failed", error: { code: "generation_timeout", message: "x" } })
    const run = await getWizardGenerationRun("run-1")
    expect(get).toHaveBeenCalledWith("/api/recruiter/assessments/generations/run-1")
    expect(run).toMatchObject({ status: "Failed", error: { code: "generation_timeout", message: "x" } })
  })
})

describe("recruiter-assessment-wizard API (ATS-PR-004 FE)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("CAF1_GenerationNotesRoundTripThroughTheApi", async () => {
    const withNotes = structuredClone(DRAFT)
    ;(withNotes.config.configuration as Record<string, unknown>).generationNotes = "Enfócate en SQL avanzado."
    get.mockResolvedValueOnce(withNotes)
    const draft = await getWizardDraft("d-1")
    expect(draft.config.configuration.generationNotes).toBe("Enfócate en SQL avanzado.")

    put.mockResolvedValueOnce(withNotes)
    await saveWizardDraft("d-1", draft.config)
    expect(put.mock.calls[0][1].configuration.generationNotes).toBe("Enfócate en SQL avanzado.")

    get.mockResolvedValueOnce(DRAFT)
    expect((await getWizardDraft("d-1")).config.configuration.generationNotes).toBeNull()
  })
})

describe("recruiter-assessment-wizard API (ATS-PR-006 FE)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("normalizes and round-trips competency difficultyMix", async () => {
    const withMix = structuredClone(DRAFT)
    ;(withMix.config.configuration.competencies[0] as Record<string, unknown>).difficultyMix = {
      easyPercent: 0,
      mediumPercent: 30,
      hardPercent: 70,
    }
    get.mockResolvedValueOnce(withMix)
    const draft = await getWizardDraft("d-1")
    expect(draft.config.configuration.competencies[0].difficultyMix).toEqual({
      easyPercent: 0,
      mediumPercent: 30,
      hardPercent: 70,
    })

    put.mockResolvedValueOnce(withMix)
    await saveWizardDraft("d-1", draft.config)
    expect(put.mock.calls[0][1].configuration.competencies[0].difficultyMix).toEqual({
      easyPercent: 0,
      mediumPercent: 30,
      hardPercent: 70,
    })
  })
})
