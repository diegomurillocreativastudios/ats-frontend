import { apiClient, type ApiClientError } from "@/lib/api"
import {
  normalizeAutoAssignFields,
  type AutoAssignStageRef,
} from "@/lib/api/recruiter-assessment-stage-send"

/**
 * T2798 · Perfil psicométrico esperado por vacante.
 * Contrato: `prompt-front-t2798.md` (repo del back, rama
 * `feature/t2798-psychometric-expected-profile`). Mientras el back no esté
 * desplegado los endpoints responden 404 y los campos nuevos vienen ausentes:
 * todo se normaliza de forma defensiva (ausente = `null`).
 */
const RECRUITER_PATH = "/api/recruiter"

export type PsychometricExpectedLevel = "low" | "medium" | "high"
export type ProfileVersionStatus = "draft" | "confirmed"
export type RecommendedTestState = "available" | "linked" | "sent"
/** `exceeds` (por encima) es favorable; `outside` (por debajo) es el lado desfavorable: lo resuelve el back por escala. */
export type ProfileFitStatus = "inside" | "exceeds" | "outside" | "borderline" | "not_measured"

/** Los 5 pares válidos de niveles esperados (uno, o dos vecinos). */
export const VALID_LEVEL_COMBINATIONS: readonly (readonly PsychometricExpectedLevel[])[] = [
  ["low"],
  ["medium"],
  ["high"],
  ["low", "medium"],
  ["medium", "high"],
]

const LEVEL_ORDER: readonly PsychometricExpectedLevel[] = ["low", "medium", "high"]

export interface ProfileTrait {
  /** Estable: al editar un rasgo existente se reenvía tal cual. */
  key: string
  name: string
  description: string | null
  expectedLevels: PsychometricExpectedLevel[]
  rationale: string | null
}

export interface ProfileOutOfScopeItem {
  text: string
  reason: string
}

export interface ProfileVersion {
  id: string
  version: number
  status: ProfileVersionStatus
  requestText: string
  description: string
  traits: ProfileTrait[]
  outOfScope: ProfileOutOfScopeItem[]
  isAiGenerated: boolean
  aiModel: string | null
  aiPromptVersion: string | null
  concurrencyStamp: string
  createdAtUtc: string | null
  updatedAtUtc: string | null
  confirmedByUserId: string | null
  confirmedAtUtc: string | null
}

export interface ProfileTestMapping {
  traitKey: string
  traitName: string
  /** Nivel esperado del rasgo ("alto"). */
  traitExpectedLevels: PsychometricExpectedLevel[]
  scaleKey: string
  scaleName: string
  /** Nivel esperado de la escala (por ejemplo "bajo" para neuroticism). */
  expectedLevels: PsychometricExpectedLevel[]
}

export interface ProfileAcceptedTest {
  linkId: string
  testId: string
  testVersionId: string
  title: string
  itemCount: number
  durationMinutes: number | null
  maxAttempts: number | null
  isActive: boolean
  autoAssign: boolean
  /** Etapa elegida; `null` = default (anterior a la entrevista). */
  autoAssignStageId: string | null
  /** Etapa efectiva resuelta por el back; `null` si el default no resuelve. */
  effectiveAutoAssignStage: AutoAssignStageRef | null
  sent: boolean
  reason: string | null
  mappings: ProfileTestMapping[]
}

export interface ProfileRecommendedTest {
  testId: string
  title: string
  description: string | null
  isTemplate: boolean
  state: RecommendedTestState
  linkId: string | null
  itemCount: number
  minimumMinutes: number
  minutes: number
  maxAttempts: number
  reason: string | null
  mappings: ProfileTestMapping[]
}

export interface ProfileUncoveredTrait {
  traitKey: string
  traitName: string
}

export interface ProfileTestRecommendation {
  profileVersion: number
  summary: string
  tests: ProfileRecommendedTest[]
  uncovered: ProfileUncoveredTrait[]
  totalMinutes: number
  maxTotalMinutes: number
  exceedsMaxMinutes: boolean
  isAiGenerated: boolean
  model: string | null
  promptVersion: string | null
  generatedAtUtc: string | null
  generatedByUserId: string | null
}

export interface ProfileLimits {
  requestMaxLength: number
  feedbackMaxLength: number
  descriptionMaxLength: number
  traitNameMaxLength: number
  traitTextMaxLength: number
  maxTraits: number
  maxRecommendedTests: number
  maxTotalMinutes: number
}

/** Solo se usa si el back no manda `limits` (p. ej. mocks); el contrato manda. */
export const FALLBACK_PROFILE_LIMITS: ProfileLimits = {
  requestMaxLength: 1500,
  feedbackMaxLength: 500,
  descriptionMaxLength: 1500,
  traitNameMaxLength: 80,
  traitTextMaxLength: 400,
  maxTraits: 8,
  maxRecommendedTests: 3,
  maxTotalMinutes: 45,
}

export interface VacancyPsychometricProfile {
  vacancyId: string
  editable: boolean
  draft: ProfileVersion | null
  current: ProfileVersion | null
  tests: ProfileAcceptedTest[]
  uncoveredTraits: ProfileUncoveredTrait[]
  limits: ProfileLimits
  recommendation: ProfileTestRecommendation | null
  testsReviewSuggested: boolean
}

// ------------------------------------------------------------------- helpers

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function str(record: Record<string, unknown>, key: string): string | null {
  const value = record[key]
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null
}

function num(record: Record<string, unknown>, key: string): number | null {
  const value = record[key]
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function bool(record: Record<string, unknown>, key: string): boolean | null {
  const value = record[key]
  return typeof value === "boolean" ? value : null
}

function arr(record: Record<string, unknown>, key: string): unknown[] {
  const value = record[key]
  return Array.isArray(value) ? value : []
}

export function normalizeLevels(raw: unknown): PsychometricExpectedLevel[] {
  if (!Array.isArray(raw)) return []
  const found = new Set<PsychometricExpectedLevel>()
  for (const item of raw) {
    if (item === "low" || item === "medium" || item === "high") found.add(item)
  }
  return LEVEL_ORDER.filter((level) => found.has(level))
}

/** true si es uno de los 5 pares válidos (misma regla que el back). */
export function isValidExpectedLevels(levels: readonly PsychometricExpectedLevel[]): boolean {
  return VALID_LEVEL_COMBINATIONS.some(
    (combo) => combo.length === levels.length && combo.every((level, i) => levels[i] === level),
  )
}

/** Normaliza el orden bajo → medio → alto para comparar y enviar. */
export function sortLevels(levels: readonly PsychometricExpectedLevel[]): PsychometricExpectedLevel[] {
  return LEVEL_ORDER.filter((level) => levels.includes(level))
}

// -------------------------------------------------------------- normalizers

function normalizeTrait(raw: unknown): ProfileTrait | null {
  const record = asRecord(raw)
  if (!record) return null
  const key = str(record, "key")
  const name = str(record, "name")
  if (!key || !name) return null
  return {
    key,
    name,
    description: str(record, "description"),
    expectedLevels: normalizeLevels(record.expectedLevels),
    rationale: str(record, "rationale"),
  }
}

export function normalizeOutOfScope(raw: unknown): ProfileOutOfScopeItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): ProfileOutOfScopeItem | null => {
      const record = asRecord(item)
      if (!record) return null
      const text = str(record, "text")
      if (!text) return null
      return { text, reason: str(record, "reason") ?? "" }
    })
    .filter((item): item is ProfileOutOfScopeItem => item != null)
}

export function normalizeProfileVersion(raw: unknown): ProfileVersion | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = str(record, "id")
  if (!id) return null
  return {
    id,
    version: num(record, "version") ?? 0,
    status: str(record, "status") === "confirmed" ? "confirmed" : "draft",
    requestText: typeof record.requestText === "string" ? record.requestText : "",
    description: typeof record.description === "string" ? record.description : "",
    traits: arr(record, "traits")
      .map(normalizeTrait)
      .filter((trait): trait is ProfileTrait => trait != null),
    outOfScope: normalizeOutOfScope(record.outOfScope),
    isAiGenerated: bool(record, "isAiGenerated") ?? false,
    aiModel: str(record, "aiModel"),
    aiPromptVersion: str(record, "aiPromptVersion"),
    concurrencyStamp: str(record, "concurrencyStamp") ?? "",
    createdAtUtc: str(record, "createdAtUtc"),
    updatedAtUtc: str(record, "updatedAtUtc"),
    confirmedByUserId: str(record, "confirmedByUserId"),
    confirmedAtUtc: str(record, "confirmedAtUtc"),
  }
}

function normalizeMapping(raw: unknown): ProfileTestMapping | null {
  const record = asRecord(raw)
  if (!record) return null
  const traitKey = str(record, "traitKey")
  const scaleKey = str(record, "scaleKey")
  if (!traitKey || !scaleKey) return null
  return {
    traitKey,
    traitName: str(record, "traitName") ?? traitKey,
    traitExpectedLevels: normalizeLevels(record.traitExpectedLevels),
    scaleKey,
    scaleName: str(record, "scaleName") ?? scaleKey,
    expectedLevels: normalizeLevels(record.expectedLevels),
  }
}

function normalizeMappings(record: Record<string, unknown>): ProfileTestMapping[] {
  return arr(record, "mappings")
    .map(normalizeMapping)
    .filter((m): m is ProfileTestMapping => m != null)
}

function stageFields(record: Record<string, unknown>) {
  const { autoAssignStageId, effectiveAutoAssignStage } = normalizeAutoAssignFields(record)
  return { autoAssignStageId, effectiveAutoAssignStage }
}

function normalizeAcceptedTest(raw: unknown): ProfileAcceptedTest | null {
  const record = asRecord(raw)
  if (!record) return null
  const linkId = str(record, "linkId")
  const testId = str(record, "testId")
  if (!linkId || !testId) return null
  return {
    linkId,
    testId,
    testVersionId: str(record, "testVersionId") ?? "",
    title: str(record, "title") ?? "—",
    itemCount: num(record, "itemCount") ?? 0,
    durationMinutes: num(record, "durationMinutes"),
    maxAttempts: num(record, "maxAttempts"),
    isActive: bool(record, "isActive") ?? true,
    autoAssign: bool(record, "autoAssign") ?? false,
    ...stageFields(record),
    sent: bool(record, "sent") ?? false,
    reason: str(record, "reason"),
    mappings: normalizeMappings(record),
  }
}

function normalizeRecommendedState(raw: string | null): RecommendedTestState {
  return raw === "linked" || raw === "sent" ? raw : "available"
}

function normalizeRecommendedTest(raw: unknown): ProfileRecommendedTest | null {
  const record = asRecord(raw)
  if (!record) return null
  const testId = str(record, "testId")
  if (!testId) return null
  const minutes = num(record, "minutes") ?? num(record, "minimumMinutes") ?? 0
  return {
    testId,
    title: str(record, "title") ?? "—",
    description: str(record, "description"),
    isTemplate: bool(record, "isTemplate") ?? false,
    state: normalizeRecommendedState(str(record, "state")),
    linkId: str(record, "linkId"),
    itemCount: num(record, "itemCount") ?? 0,
    minimumMinutes: num(record, "minimumMinutes") ?? minutes,
    minutes,
    maxAttempts: num(record, "maxAttempts") ?? 1,
    reason: str(record, "reason"),
    mappings: normalizeMappings(record),
  }
}

function normalizeUncovered(raw: unknown): ProfileUncoveredTrait[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): ProfileUncoveredTrait | null => {
      const record = asRecord(item)
      if (!record) return null
      const traitKey = str(record, "traitKey")
      if (!traitKey) return null
      return { traitKey, traitName: str(record, "traitName") ?? traitKey }
    })
    .filter((item): item is ProfileUncoveredTrait => item != null)
}

function normalizeRecommendation(raw: unknown): ProfileTestRecommendation | null {
  const record = asRecord(raw)
  if (!record) return null
  return {
    profileVersion: num(record, "profileVersion") ?? 0,
    summary: str(record, "summary") ?? "",
    tests: arr(record, "tests")
      .map(normalizeRecommendedTest)
      .filter((t): t is ProfileRecommendedTest => t != null),
    uncovered: normalizeUncovered(record.uncovered),
    totalMinutes: num(record, "totalMinutes") ?? 0,
    maxTotalMinutes: num(record, "maxTotalMinutes") ?? FALLBACK_PROFILE_LIMITS.maxTotalMinutes,
    exceedsMaxMinutes: bool(record, "exceedsMaxMinutes") ?? false,
    isAiGenerated: bool(record, "isAiGenerated") ?? true,
    model: str(record, "model"),
    promptVersion: str(record, "promptVersion"),
    generatedAtUtc: str(record, "generatedAtUtc"),
    generatedByUserId: str(record, "generatedByUserId"),
  }
}

function normalizeLimits(raw: unknown): ProfileLimits {
  const record = asRecord(raw)
  if (!record) return FALLBACK_PROFILE_LIMITS
  const pick = (key: keyof ProfileLimits) => num(record, key) ?? FALLBACK_PROFILE_LIMITS[key]
  return {
    requestMaxLength: pick("requestMaxLength"),
    feedbackMaxLength: pick("feedbackMaxLength"),
    descriptionMaxLength: pick("descriptionMaxLength"),
    traitNameMaxLength: pick("traitNameMaxLength"),
    traitTextMaxLength: pick("traitTextMaxLength"),
    maxTraits: pick("maxTraits"),
    maxRecommendedTests: pick("maxRecommendedTests"),
    maxTotalMinutes: pick("maxTotalMinutes"),
  }
}

export function normalizeVacancyPsychometricProfile(
  raw: unknown,
): VacancyPsychometricProfile | null {
  const record = asRecord(raw)
  if (!record) return null
  const vacancyId = str(record, "vacancyId")
  if (!vacancyId) return null
  return {
    vacancyId,
    editable: bool(record, "editable") ?? true,
    draft: normalizeProfileVersion(record.draft),
    current: normalizeProfileVersion(record.current),
    tests: arr(record, "tests")
      .map(normalizeAcceptedTest)
      .filter((t): t is ProfileAcceptedTest => t != null),
    uncoveredTraits: normalizeUncovered(record.uncoveredTraits),
    limits: normalizeLimits(record.limits),
    recommendation: normalizeRecommendation(record.recommendation),
    testsReviewSuggested: bool(record, "testsReviewSuggested") ?? false,
  }
}

// ------------------------------------------------------------------- errores

export type PsychometricProfileErrorCode =
  | "not_found"
  | "vacancy_closed"
  | "not_psychometric"
  | "stale_profile"
  | "no_draft"
  | "no_confirmed_profile"
  | "no_catalog_tests"
  | "no_recommendation"
  | "test_not_recommended"
  | "test_already_sent"
  | "stage_invalid"
  | "link_missing"
  | "ai_unavailable"
  | "ipip_duration_below_minimum"

export type PsychometricProfileFieldErrorCode =
  | "required"
  | "too_long"
  | "too_many"
  | "invalid_key"
  | "duplicated_key"
  | "invalid_levels"
  | "test_not_recommended"
  | "ipip_duration_below_minimum"

export interface PsychometricProfileFieldError {
  field: string
  /** Código estable, o `null` si no viene / no se reconoce. */
  code: string | null
}

export interface PsychometricProfileError {
  status: number | null
  /** Código de la raíz del error (`null` = validación por campo u otro). */
  code: string | null
  /** Solo útil para `not_psychometric` (ya viene en español). */
  message: string | null
  fieldErrors: PsychometricProfileFieldError[]
  outOfScope: ProfileOutOfScopeItem[]
}

/**
 * Lee el cuerpo de error del contrato (`error`, `code`, `fieldErrors`,
 * `outOfScope`). Los `message` en inglés NUNCA se muestran: se traduce por código.
 */
export function parsePsychometricProfileError(error: unknown): PsychometricProfileError {
  const apiError = error as Partial<ApiClientError> | null
  const status = typeof apiError?.status === "number" ? apiError.status : null
  const body = asRecord(apiError?.body)
  const code = body ? str(body, "code") : null
  const fieldErrors = body
    ? arr(body, "fieldErrors")
        .map((item): PsychometricProfileFieldError | null => {
          const record = asRecord(item)
          const field = record ? str(record, "field") : null
          if (!record || !field) return null
          return { field, code: str(record, "code") }
        })
        .filter((item): item is PsychometricProfileFieldError => item != null)
    : []
  return {
    status,
    code: code ?? (status === 404 ? "not_found" : null),
    message: code === "not_psychometric" && body ? str(body, "error") : null,
    fieldErrors,
    outOfScope: body ? normalizeOutOfScope(body.outOfScope) : [],
  }
}

// -------------------------------------------------------------------- inputs

export interface AiDraftInput {
  requestText?: string | null
  feedback?: string | null
  concurrencyStamp?: string | null
}

export interface ManualTraitInput {
  /** `""` o `null` para un rasgo nuevo; el back la genera del nombre. */
  key: string | null
  name: string
  description: string | null
  expectedLevels: PsychometricExpectedLevel[]
  rationale: string | null
}

export interface ManualDraftInput {
  requestText?: string | null
  description: string
  traits: ManualTraitInput[]
  concurrencyStamp: string | null
}

export interface AcceptTestItemInput {
  testId: string
  title?: string | null
  instructionsIntro?: string | null
  durationMinutes?: number | null
  maxAttempts?: number | null
  autoAssign?: boolean
  /**
   * Etapa del envío automático. `undefined` = no se manda (pruebas ya vinculadas);
   * `null` = default (anterior a la entrevista); string = etapa elegida.
   */
  autoAssignStageId?: string | null
}

// ----------------------------------------------------------------- endpoints

const basePath = (vacancyId: string) =>
  `${RECRUITER_PATH}/vacancies/${encodeURIComponent(vacancyId)}/psychometric-profile`

function requireProfile(raw: unknown): VacancyPsychometricProfile {
  const profile = normalizeVacancyPsychometricProfile(raw)
  if (!profile) throw new Error("Respuesta de perfil psicométrico inválida")
  return profile
}

/** 3.1 */
export async function getVacancyPsychometricProfile(
  vacancyId: string,
): Promise<VacancyPsychometricProfile> {
  return requireProfile(await apiClient.get(basePath(vacancyId)))
}

/** 3.2 (IA 1): sugerir, regenerar o pedir cambios. */
export async function requestPsychometricAiDraft(
  vacancyId: string,
  input: AiDraftInput,
): Promise<VacancyPsychometricProfile> {
  return requireProfile(
    await apiClient.post(`${basePath(vacancyId)}/ai-draft`, {
      requestText: input.requestText ?? null,
      feedback: input.feedback ?? null,
      concurrencyStamp: input.concurrencyStamp ?? null,
    }),
  )
}

/** 3.3 */
export async function saveManualPsychometricDraft(
  vacancyId: string,
  input: ManualDraftInput,
): Promise<VacancyPsychometricProfile> {
  return requireProfile(
    await apiClient.put(`${basePath(vacancyId)}/draft`, {
      requestText: input.requestText ?? null,
      description: input.description,
      traits: input.traits.map((trait) => ({
        key: trait.key && trait.key.trim() !== "" ? trait.key : "",
        name: trait.name,
        description: trait.description,
        expectedLevels: sortLevels(trait.expectedLevels),
        rationale: trait.rationale,
      })),
      concurrencyStamp: input.concurrencyStamp,
    }),
  )
}

/** 3.4 */
export async function discardPsychometricDraft(
  vacancyId: string,
): Promise<VacancyPsychometricProfile> {
  return requireProfile(await apiClient.delete(`${basePath(vacancyId)}/draft`))
}

/** 3.5 */
export async function confirmPsychometricDraft(
  vacancyId: string,
  concurrencyStamp: string,
): Promise<VacancyPsychometricProfile> {
  return requireProfile(
    await apiClient.post(`${basePath(vacancyId)}/confirm`, { concurrencyStamp }),
  )
}

/** 3.6 (IA 2) */
export async function requestPsychometricTestRecommendation(
  vacancyId: string,
): Promise<VacancyPsychometricProfile> {
  return requireProfile(
    await apiClient.post(`${basePath(vacancyId)}/ai-test-recommendation`, {}),
  )
}

/** 3.7 */
export async function acceptPsychometricTests(
  vacancyId: string,
  items: readonly AcceptTestItemInput[],
): Promise<VacancyPsychometricProfile> {
  return requireProfile(
    await apiClient.post(`${basePath(vacancyId)}/tests/accept`, {
      items: items.map((item) => ({
        testId: item.testId,
        title: item.title ?? null,
        instructionsIntro: item.instructionsIntro ?? null,
        durationMinutes: item.durationMinutes ?? null,
        maxAttempts: item.maxAttempts ?? null,
        autoAssign: item.autoAssign ?? false,
        ...(item.autoAssignStageId !== undefined
          ? { autoAssignStageId: item.autoAssignStageId }
          : {}),
      })),
    }),
  )
}

/** 3.8: solo si `sent` es false. */
export async function removePsychometricProfileTest(
  vacancyId: string,
  linkId: string,
): Promise<VacancyPsychometricProfile> {
  return requireProfile(
    await apiClient.delete(`${basePath(vacancyId)}/tests/${encodeURIComponent(linkId)}`),
  )
}

/** 3.9 (existente): deja de enviar a candidatos nuevos. Responde el enlace, no el DTO. */
export async function deactivateVacancyAssessmentLink(
  vacancyId: string,
  linkId: string,
): Promise<void> {
  await apiClient.delete(
    `${RECRUITER_PATH}/vacancies/${encodeURIComponent(vacancyId)}/assessments/${encodeURIComponent(linkId)}`,
  )
}

// ---------------------------------------------------------------- profileFit

export interface ProfileFitScale {
  scaleKey: string
  /** `null` si el intento no trae resultado (el back manda la clave, no se muestra). */
  displayName: string | null
  percent: number | null
  level: PsychometricExpectedLevel | null
  expectedLevels: PsychometricExpectedLevel[]
  status: ProfileFitStatus
  withinExpected: boolean | null
}

export interface ProfileFitTrait {
  traitKey: string
  traitName: string
  expectedLevels: PsychometricExpectedLevel[]
  status: ProfileFitStatus
  scales: ProfileFitScale[]
}

export interface ProfileFitCounts {
  profileVersion: number
  total: number
  inside: number
  exceeds: number
  outside: number
  borderline: number
  notMeasured: number
}

export interface ProfileFit extends ProfileFitCounts {
  profileDescription: string | null
  traits: ProfileFitTrait[]
}

function normalizeFitStatus(raw: string | null): ProfileFitStatus {
  return raw === "inside" || raw === "exceeds" || raw === "outside" || raw === "borderline" ? raw : "not_measured"
}

function singleLevel(raw: unknown): PsychometricExpectedLevel | null {
  return raw === "low" || raw === "medium" || raw === "high" ? raw : null
}

/** Conteos del listado de candidatos (5.2). `null` = no aplica. */
export function normalizeProfileFitCounts(raw: unknown): ProfileFitCounts | null {
  const record = asRecord(raw)
  if (!record) return null
  const total = num(record, "total")
  if (total == null) return null
  return {
    profileVersion: num(record, "profileVersion") ?? 0,
    total,
    inside: num(record, "inside") ?? 0,
    exceeds: num(record, "exceeds") ?? 0,
    outside: num(record, "outside") ?? 0,
    borderline: num(record, "borderline") ?? 0,
    notMeasured: num(record, "notMeasured") ?? 0,
  }
}

/** Detalle por rasgo de una sesión (5.1). `null` = no aplica. */
export function normalizeProfileFit(raw: unknown): ProfileFit | null {
  const record = asRecord(raw)
  const counts = normalizeProfileFitCounts(raw)
  if (!record || !counts) return null
  const traits = arr(record, "traits")
    .map((item): ProfileFitTrait | null => {
      const trait = asRecord(item)
      if (!trait) return null
      const traitKey = str(trait, "traitKey")
      if (!traitKey) return null
      const scales = arr(trait, "scales")
        .map((scaleRaw): ProfileFitScale | null => {
          const scale = asRecord(scaleRaw)
          if (!scale) return null
          const scaleKey = str(scale, "scaleKey")
          if (!scaleKey) return null
          const percent = num(scale, "percent")
          const level = singleLevel(scale.level)
          const measured = percent != null && level != null
          return {
            scaleKey,
            // Sin resultado el back manda la clave en `displayName`: no se muestra.
            displayName: measured ? str(scale, "displayName") : null,
            percent,
            level,
            expectedLevels: normalizeLevels(scale.expectedLevels),
            status: measured ? normalizeFitStatus(str(scale, "status")) : "not_measured",
            withinExpected: bool(scale, "withinExpected"),
          }
        })
        .filter((s): s is ProfileFitScale => s != null)
      return {
        traitKey,
        traitName: str(trait, "traitName") ?? traitKey,
        expectedLevels: normalizeLevels(trait.expectedLevels),
        status: normalizeFitStatus(str(trait, "status")),
        scales,
      }
    })
    .filter((t): t is ProfileFitTrait => t != null)
  return { ...counts, profileDescription: str(record, "profileDescription"), traits }
}
