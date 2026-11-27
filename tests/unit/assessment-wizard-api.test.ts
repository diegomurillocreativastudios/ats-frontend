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
    application: { sendNow: false, autoAssign: false },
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
    await linkIpipAssessment("v-1", "iv-1")
    expect(post).toHaveBeenCalledWith("/api/recruiter/vacancies/v-1/assessments/ipip", { ipipInstrumentVersionId: "iv-1" })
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
