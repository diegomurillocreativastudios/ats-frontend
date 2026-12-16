import { apiClient, type ApiClientError } from "@/lib/api"
import {
  normalizeAutoAssignFields,
  type AutoAssignStageRef,
} from "@/lib/api/recruiter-assessment-stage-send"
import {
  normalizeDurationEstimate,
  type AssessmentDurationEstimate,
} from "@/lib/pruebas/duration-estimate"
import {
  normalizeAssessmentTestDetail,
  type AssessmentTestDetailView,
} from "@/lib/api/recruiter-assessments-tests"

/**
 * Wizard de evaluaciones con IA desde la vacante (ATS-PR-003).
 * Spec: docs/ats-pr-003-wizard-frontend.md · backend: docs/ats-pr-003-wizard-evaluaciones.md (ats-backend).
 */
const RECRUITER_PATH = "/api/recruiter"
const DRAFTS_PATH = `${RECRUITER_PATH}/assessment-wizard/drafts`

export type WizardSeniority = "Junior" | "Mid" | "Senior"
export type WizardDifficulty = "Easy" | "Medium" | "Hard"
export type WizardQuestionType = "SingleChoice" | "MultipleChoice" | "TrueFalse" | "ShortText" | "OpenText"
export type WizardDraftStatus = "InProgress" | "Confirmed" | "Published" | "Discarded"
export type AssessmentOriginName = "Manual" | "AiGenerated" | "Template" | "Catalog"

export interface CompetencyDifficultyMix {
  easyPercent: number
  mediumPercent: number
  hardPercent: number
}

export interface WizardCompetency {
  key: string
  name: string
  weight: number
  difficultyMix?: CompetencyDifficultyMix | null
}

export interface WizardContext {
  name: string | null
  roleTitle: string | null
  area: string | null
  seniority: WizardSeniority | null
  language: string | null
  requirements: string | null
  technicalSheet: string | null
}

export interface WizardConfiguration {
  competencies: WizardCompetency[]
  allowedQuestionTypes: WizardQuestionType[]
  questionCount: number | null
  difficulty: WizardDifficulty | null
  theoryPercent: number | null
  durationMinutes: number | null
  maxAttempts: number | null
  validityDays: number | null
  passingScorePercent: number | null
  shuffleQuestions: boolean | null
  /** Shown to the candidate before starting. Never sent to the AI. */
  instructions: string | null
  /** ATS-PR-004: hints for the AI generator. Never shown to the candidate. */
  generationNotes: string | null
}

export interface WizardConfig {
  context: WizardContext
  configuration: WizardConfiguration
  application: {
    sendNow: boolean
    autoAssign: boolean
    /** Etapa del envío automático; `null` = default (anterior a la entrevista). */
    autoAssignStageId: string | null
  }
}

export interface WizardFieldError {
  field: string
  message: string
}

export interface WizardDraft {
  id: string
  vacancyId: string
  status: WizardDraftStatus
  currentStep: number
  config: WizardConfig
  /** Errores por número de paso (1 contexto, 2 configuración). */
  stepErrors: Record<number, WizardFieldError[]>
  assessmentTestId: string | null
  generationRunId: string | null
  updatedAtUtc: string | null
  durationEstimate?: AssessmentDurationEstimate | null
}

export interface WizardConfirmResult {
  draft: WizardDraft
  /** Vacío mientras la generación asíncrona no termina. */
  testId: string
  generationRunId: string | null
}

export type WizardGenerationStatus = "Queued" | "Running" | "Succeeded" | "Failed"

export interface WizardGenerationRun {
  id: string
  status: WizardGenerationStatus
  assessmentTestId: string | null
  error: { code: string | null; message: string | null } | null
}

export interface WizardPublishResult {
  draft: WizardDraft
  testId: string
  vacancyLinkId: string
  templateTestId: string | null
}

export interface VacancyAssessmentTabTest {
  testId: string
  title: string
  type: "Technical" | "Psychometric"
  origin: AssessmentOriginName
  status: "Draft" | "Published" | "Archived"
  versionNumber: number
  linkId: string | null
  linkActive: boolean
  autoAssign: boolean
  autoAssignStageId: string | null
  effectiveAutoAssignStage: AutoAssignStageRef | null
}

export interface VacancyAssessmentTabDraft {
  draftId: string
  name: string | null
  currentStep: number
  status: WizardDraftStatus
  updatedAtUtc: string | null
}

export interface VacancyAssessmentTab {
  tests: VacancyAssessmentTabTest[]
  drafts: VacancyAssessmentTabDraft[]
}

export type WizardErrorCode =
  | "wizard_step_invalid"
  | "wizard_step_out_of_order"
  | "wizard_already_confirmed"
  | "wizard_not_confirmed"
  | "wizard_not_in_progress"
  | "wizard_summary_stale"
  | "generation_failed"
  | "generation_unavailable"
  | "generation_daily_limit_reached"
  | "generation_timeout"
  | "ipip_unavailable"
  | "ipip_already_linked"
  | "not_found"

export type WizardDifficultySource = "competency" | "global"

export interface WizardSummaryCompetency {
  key: string
  name: string
  weight: number
  questionCount: number
  theoryCount: number
  difficultyMix: CompetencyDifficultyMix | null
  difficultySource: WizardDifficultySource
}

export interface WizardSuggestion {
  code: string
  message: string
  field: string
  value: string | null
  source: string
}

export interface WizardSummary {
  draftId: string
  isConfirmed: boolean
  configHash: string
  name: string | null
  roleTitle: string | null
  area: string | null
  seniority: WizardSeniority | null
  language: string | null
  allowedQuestionTypes: WizardQuestionType[]
  questionCount: number | null
  difficulty: WizardDifficulty | null
  theoryPercent: number | null
  durationMinutes: number | null
  maxAttempts: number | null
  validityDays: number | null
  passingScorePercent: number | null
  shuffleQuestions: boolean | null
  hasGenerationNotes: boolean
  competencies: WizardSummaryCompetency[]
  durationEstimate: AssessmentDurationEstimate | null
  suggestions: WizardSuggestion[]
}

// ------------------------------------------------------------------ normalization

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function list<T>(value: unknown, map: (item: unknown) => T | null): T[] {
  return Array.isArray(value) ? value.map(map).filter((item): item is T => item !== null) : []
}

function normalizeFieldErrors(value: unknown): WizardFieldError[] {
  return list(value, (item) => {
    const row = asRecord(item)
    const message = str(row.message)
    return message ? { field: str(row.field) ?? "", message } : null
  })
}

function normalizeDifficultyMix(value: unknown): CompetencyDifficultyMix | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const row = asRecord(value)
  const easy = num(row.easyPercent)
  const medium = num(row.mediumPercent)
  const hard = num(row.hardPercent)
  if (easy === null || medium === null || hard === null) return null
  return { easyPercent: easy, mediumPercent: medium, hardPercent: hard }
}

export function normalizeWizardSummary(raw: unknown): WizardSummary {
  const record = asRecord(raw)
  return {
    draftId: str(record.draftId) ?? "",
    isConfirmed: record.isConfirmed === true,
    configHash: str(record.configHash) ?? "",
    name: str(record.name),
    roleTitle: str(record.roleTitle),
    area: str(record.area),
    seniority: (str(record.seniority) as WizardSeniority | null) ?? null,
    language: str(record.language),
    allowedQuestionTypes: list(record.allowedQuestionTypes, (item) => str(item) as WizardQuestionType | null),
    questionCount: num(record.questionCount),
    difficulty: (str(record.difficulty) as WizardDifficulty | null) ?? null,
    theoryPercent: num(record.theoryPercent),
    durationMinutes: num(record.durationMinutes),
    maxAttempts: num(record.maxAttempts),
    validityDays: num(record.validityDays),
    passingScorePercent: num(record.passingScorePercent),
    shuffleQuestions: typeof record.shuffleQuestions === "boolean" ? record.shuffleQuestions : null,
    hasGenerationNotes: record.hasGenerationNotes === true,
    competencies: list(record.competencies, (item) => {
      const row = asRecord(item)
      return {
        key: str(row.key) ?? "",
        name: str(row.name) ?? "",
        weight: num(row.weight) ?? 0,
        questionCount: num(row.questionCount) ?? 0,
        theoryCount: num(row.theoryCount) ?? 0,
        difficultyMix: normalizeDifficultyMix(row.difficultyMix) ?? null,
        difficultySource: str(row.difficultySource) === "competency" ? "competency" : "global",
      }
    }),
    durationEstimate: normalizeDurationEstimate(record.durationEstimate),
    suggestions: list(record.suggestions, (item) => {
      const row = asRecord(item)
      const message = str(row.message)
      if (!message) return null
      return {
        code: str(row.code) ?? "",
        message,
        field: str(row.field) ?? "",
        value: str(row.value),
        source: str(row.source) ?? "system",
      }
    }),
  }
}

export function normalizeWizardConfig(raw: unknown): WizardConfig {
  const record = asRecord(raw)
  const context = asRecord(record.context)
  const configuration = asRecord(record.configuration)
  const application = asRecord(record.application)
  return {
    context: {
      name: str(context.name),
      roleTitle: str(context.roleTitle),
      area: str(context.area),
      seniority: (str(context.seniority) as WizardSeniority | null) ?? null,
      language: str(context.language),
      requirements: str(context.requirements),
      technicalSheet: str(context.technicalSheet),
    },
    configuration: {
      competencies: list(configuration.competencies, (item) => {
        const row = asRecord(item)
        const difficultyMix = normalizeDifficultyMix(row.difficultyMix)
        return {
          key: str(row.key) ?? "",
          name: str(row.name) ?? "",
          weight: num(row.weight) ?? 0,
          ...(difficultyMix !== undefined ? { difficultyMix } : {}),
        }
      }),
      allowedQuestionTypes: list(configuration.allowedQuestionTypes, (item) => str(item) as WizardQuestionType | null),
      questionCount: num(configuration.questionCount),
      difficulty: (str(configuration.difficulty) as WizardDifficulty | null) ?? null,
      theoryPercent: num(configuration.theoryPercent),
      durationMinutes: num(configuration.durationMinutes),
      maxAttempts: num(configuration.maxAttempts),
      validityDays: num(configuration.validityDays),
      passingScorePercent: num(configuration.passingScorePercent),
      shuffleQuestions: typeof configuration.shuffleQuestions === "boolean" ? configuration.shuffleQuestions : null,
      instructions: str(configuration.instructions),
      generationNotes: str(configuration.generationNotes),
    },
    application: {
      sendNow: application.sendNow === true,
      autoAssign: application.autoAssign === true,
      autoAssignStageId: str(application.autoAssignStageId),
    },
  }
}

export function normalizeWizardDraft(raw: unknown): WizardDraft {
  const record = asRecord(raw)
  const stepErrors: Record<number, WizardFieldError[]> = {}
  for (const [step, errors] of Object.entries(asRecord(record.stepErrors))) {
    const parsed = Number(step)
    if (Number.isInteger(parsed)) stepErrors[parsed] = normalizeFieldErrors(errors)
  }
  return {
    id: str(record.id) ?? "",
    vacancyId: str(record.vacancyId) ?? "",
    status: (str(record.status) as WizardDraftStatus | null) ?? "InProgress",
    currentStep: num(record.currentStep) ?? 1,
    config: normalizeWizardConfig(record.config),
    stepErrors,
    assessmentTestId: str(record.assessmentTestId),
    generationRunId: str(record.generationRunId),
    updatedAtUtc: str(record.updatedAtUtc),
    durationEstimate: normalizeDurationEstimate(record.durationEstimate),
  }
}

export function normalizeVacancyAssessmentTab(raw: unknown): VacancyAssessmentTab {
  const record = asRecord(raw)
  return {
    tests: list(record.tests, (item) => {
      const row = asRecord(item)
      const testId = str(row.testId)
      if (!testId) return null
      const normalized = normalizeAutoAssignFields(row)
      return {
        testId,
        title: str(row.title) ?? "",
        type: str(row.type) === "Psychometric" ? "Psychometric" : "Technical",
        origin: (str(row.origin) as AssessmentOriginName | null) ?? "Manual",
        status: (str(row.status) as VacancyAssessmentTabTest["status"] | null) ?? "Draft",
        versionNumber: num(row.versionNumber) ?? 0,
        linkId: str(row.linkId),
        linkActive: row.linkActive === true,
        autoAssign: row.autoAssign === true,
        autoAssignStageId: normalized.autoAssignStageId,
        effectiveAutoAssignStage: normalized.effectiveAutoAssignStage,
      }
    }),
    drafts: list(record.drafts, (item) => {
      const row = asRecord(item)
      const draftId = str(row.draftId)
      if (!draftId) return null
      return {
        draftId,
        name: str(row.name),
        currentStep: num(row.currentStep) ?? 1,
        status: (str(row.status) as WizardDraftStatus | null) ?? "InProgress",
        updatedAtUtc: str(row.updatedAtUtc),
      }
    }),
  }
}

function testIdOf(raw: unknown): string {
  return str(asRecord(asRecord(raw).test).id) ?? ""
}

// ------------------------------------------------------------------ errors

export function getWizardErrorCode(error: unknown): WizardErrorCode | string | null {
  if (typeof error !== "object" || error === null) return null
  const body = asRecord((error as ApiClientError).body)
  const code = str(body.code)?.trim()
  if (code) return code
  return (error as ApiClientError).status === 404 ? "not_found" : null
}

export function getWizardFieldErrors(error: unknown): WizardFieldError[] {
  if (typeof error !== "object" || error === null) return []
  return normalizeFieldErrors(asRecord((error as ApiClientError).body).errors)
}

// ------------------------------------------------------------------ endpoints

const vacancyPath = (vacancyId: string) => `${RECRUITER_PATH}/vacancies/${encodeURIComponent(vacancyId)}`
const draftPath = (draftId: string) => `${DRAFTS_PATH}/${encodeURIComponent(draftId)}`

export async function getWizardPrefill(vacancyId: string): Promise<WizardConfig> {
  return normalizeWizardConfig(await apiClient.get(`${vacancyPath(vacancyId)}/assessment-wizard/prefill`))
}

export async function createWizardDraft(vacancyId: string): Promise<WizardDraft> {
  return normalizeWizardDraft(await apiClient.post(`${vacancyPath(vacancyId)}/assessment-wizard/drafts`, {}))
}

export async function getWizardDraft(draftId: string): Promise<WizardDraft> {
  return normalizeWizardDraft(await apiClient.get(draftPath(draftId)))
}

export async function saveWizardDraft(draftId: string, config: WizardConfig): Promise<WizardDraft> {
  return normalizeWizardDraft(await apiClient.put(draftPath(draftId), config))
}

export async function completeWizardStep(draftId: string, step: 1 | 2): Promise<WizardDraft> {
  return normalizeWizardDraft(await apiClient.post(`${draftPath(draftId)}/steps/${step}/complete`, {}))
}

export async function getWizardSummary(draftId: string): Promise<WizardSummary> {
  return normalizeWizardSummary(await apiClient.get(`${draftPath(draftId)}/summary`))
}

/**
 * `confirm` responde 202: la generación con IA es asíncrona. La prueba (`testId`) aún no existe;
 * hay que esperar `generationRunId` con `getWizardGenerationRun` antes de publicar.
 */
export async function confirmWizardDraft(draftId: string, configHash?: string | null): Promise<WizardConfirmResult> {
  const body = configHash ? { configHash } : {}
  const raw = asRecord(await apiClient.post(`${draftPath(draftId)}/confirm`, body))
  const draft = normalizeWizardDraft(raw.draft)
  return {
    draft,
    testId: testIdOf(raw),
    generationRunId: str(raw.generationRunId) ?? draft.generationRunId,
  }
}

export async function getWizardGenerationRun(runId: string): Promise<WizardGenerationRun> {
  const raw = asRecord(await apiClient.get(`${RECRUITER_PATH}/assessments/generations/${encodeURIComponent(runId)}`))
  const status = str(raw.status)
  const error = asRecord(raw.error)
  return {
    id: str(raw.id) ?? runId,
    status: status === "Running" || status === "Succeeded" || status === "Failed" ? status : "Queued",
    assessmentTestId: str(raw.assessmentTestId),
    error: str(error.code) || str(error.message) ? { code: str(error.code), message: str(error.message) } : null,
  }
}

export async function publishWizardDraft(
  draftId: string,
  input: { saveAsTemplate: boolean; templateTitle?: string },
): Promise<WizardPublishResult> {
  const raw = asRecord(await apiClient.post(`${draftPath(draftId)}/publish`, input))
  return {
    draft: normalizeWizardDraft(raw.draft),
    testId: testIdOf(raw),
    vacancyLinkId: str(raw.vacancyLinkId) ?? "",
    templateTestId: str(raw.templateTestId),
  }
}

export async function discardWizardDraft(draftId: string): Promise<void> {
  await apiClient.delete(draftPath(draftId))
}

/**
 * Links an IPIP catalog form (T2857): the backend copies, publishes and links it.
 * The same form twice answers 409 `ipip_already_linked`; different forms can coexist.
 */
export async function linkIpipAssessment(
  vacancyId: string,
  catalogTemplateId: string,
  title?: string,
): Promise<{ testId: string; vacancyLinkId: string }> {
  const name = title?.trim()
  const raw = await apiClient.post(`${vacancyPath(vacancyId)}/assessments/ipip`, {
    catalogTemplateId,
    ...(name ? { title: name } : {}),
  })
  return { testId: testIdOf(raw), vacancyLinkId: str(asRecord(raw).vacancyLinkId) ?? "" }
}

export async function getVacancyAssessmentTab(vacancyId: string): Promise<VacancyAssessmentTab> {
  return normalizeVacancyAssessmentTab(await apiClient.get(`${vacancyPath(vacancyId)}/assessment-tab`))
}

export async function regenerateWizardQuestion(
  draftId: string,
  questionId: string,
): Promise<AssessmentTestDetailView> {
  const raw = await apiClient.post(
    `${draftPath(draftId)}/questions/${encodeURIComponent(questionId)}/regenerate`,
    {},
  )
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail) {
    throw new Error("Invalid assessment detail returned after question regeneration.")
  }
  return detail
}
