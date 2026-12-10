import type { AssessmentKind } from "@/lib/pruebas/types"
import { apiClient, resolveBffUrl, type ApiClientError } from "@/lib/api"
import { normalizeAiSuggestion, type ReviewAiSuggestion } from "@/lib/api/recruiter-assessments-reviews"
import { normalizeWebcamSnapshotList, type WebcamSnapshotList } from "@/lib/pruebas/webcam-snapshots"
import {
  normalizeProfileFit,
  normalizeProfileFitCounts,
  type ProfileFit,
  type ProfileFitCounts,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"

const ASSESSMENTS_PATH = "/api/recruiter/assessments"
export const RESULTS_COMPARISON_PATH = `${ASSESSMENTS_PATH}/results`

export type ComparisonMode = "manual" | "all" | "top"
export type ComparisonOrderBy =
  | "score_desc"
  | "score_asc"
  | "name_asc"
  | "name_desc"
  | "date_desc"

export const COMPARISON_ORDER_OPTIONS: readonly ComparisonOrderBy[] = [
  "score_desc",
  "score_asc",
  "name_asc",
  "name_desc",
  "date_desc",
]

import {
  normalizeIntegrityLevel,
  normalizeIntegritySummary,
  type IntegrityLevel,
  type IntegritySummary,
} from "@/lib/pruebas/integrity"
import {
  normalizeIntegrityTimeline,
  type IntegrityTimeline,
} from "@/lib/pruebas/integrity-timeline"

export type ComparisonItemStatus = "scored" | "pending_review"

export interface ResultsComparisonSummary {
  count: number
  /** null when there are no candidates. */
  averagePercent: number | null
  /** null when there are no candidates. */
  bestPercent: number | null
  pendingReview: number
}

export interface ResultsComparisonItem {
  candidateProfileId: string
  applicationId: string
  assignmentId: string
  sessionId: string
  candidateName: string
  /** 0-100, already computed by the backend. */
  bestScorePercent: number
  rawScore: number
  maxScore: number
  attempts: number
  versionNumber: number
  provisional: boolean
  status: ComparisonItemStatus
  bestSubmittedAt: string | null
  /** T2799: riesgo de integridad del mejor intento; informativo. */
  integrityLevel: IntegrityLevel | null
}

export interface ResultsComparison {
  testVersionId: string
  versionNumber: number
  summary: ResultsComparisonSummary
  totalCount: number
  truncated: boolean
  otherVersionCount: number
  items: ResultsComparisonItem[]
}

export interface ResultsComparisonQuery {
  vacancyId: string
  testId: string
  testVersionId?: string | null
  mode: ComparisonMode
  candidateIds?: readonly string[]
  top?: number | null
  orderBy?: ComparisonOrderBy
  search?: string | null
}

/** Open (free-text) answer of one session, as exposed by `/result`. */
export interface AssignmentOpenAnswer {
  answerId: string
  prompt: string
  text: string
  maxPoints: number
  /** Puntos que puso una persona. */
  manualPoints: number | null
  /** Lo calificó una persona. */
  reviewed: boolean
  /** Cuenta como calificada: una persona la calificó o la IA la aceptó (la que manda el badge). */
  graded: boolean
  /** Sugerencia de la IA (solo RRHH); `null` si la respuesta no pasó por IA. */
  aiSuggestion: ReviewAiSuggestion | null
}

export type AssignmentSessionScoring = "scored" | "pending_review" | "other"

export type PsychometricLevel = "low" | "medium" | "high"
export type PsychometricValidityStatus = "reliable" | "caution" | "incomplete"
/** The backend may add codes; unknown ones are kept as plain strings. */
export type PsychometricValidityCode =
  | "same_answers"
  | "long_string"
  | "too_fast"
  | "inconsistent"
  | "incomplete"
  | (string & {})
export type PsychometricAlignmentKind = "strength" | "explore"

export interface PsychometricValidityFlag {
  code: PsychometricValidityCode
  value: number
  threshold: number
}

export interface PsychometricValidity {
  status: PsychometricValidityStatus
  neverDisqualifies: boolean
  /** Empty when `status === "reliable"`. */
  flags: PsychometricValidityFlag[]
}

export interface PsychometricScale {
  key: string
  displayName: string
  /** 0-100. Not a percentile and not a grade. */
  percent: number
  level: PsychometricLevel
  text: string | null
  itemCount: number
  /** Empty for Mini-IPIP / IPIP-50 and always empty inside a facet. */
  facets: PsychometricScale[]
}

export interface PsychometricInterpretation {
  validity: PsychometricValidity
  /** Empty when `validity.status === "incomplete"`. */
  traits: PsychometricScale[]
}

export interface PsychometricAlignmentPoint {
  scaleKey: string
  displayName: string
  percent: number
  level: PsychometricLevel
  kind: PsychometricAlignmentKind
  text: string
}

/** T2799 fase 3: señales de integridad de una pregunta (solo preguntas con señales). */
export interface TechnicalIntegrityQuestion {
  /** Número de pregunta (desde 1). */
  order: number
  /** Enunciado, ya recortado por el back. Texto plano. */
  prompt: string
  earned: number | null
  max: number | null
  awayCount: number
  awaySeconds: number
  /** Veces que copió o cortó. */
  copies: number
  pastes: number
  pastedChars: number
  /** 0–1: parte de la respuesta final que coincide con lo pegado. */
  pastedShare: number
  /** Supera los umbrales del back (≥ 50 % pegado o ≥ 30 s fuera). */
  flagged: boolean
}

export interface PsychometricAiSummary {
  /** T2799 fase 3: `technical` se pinta distinto; ausente = IPIP. */
  kind?: "technical" | "psychometric"
  /** Solo técnicas; vacío si no hay nada que reportar. */
  integrityQuestions?: TechnicalIntegrityQuestion[]
  isAiGenerated: boolean
  validityStatus: "reliable" | "caution"
  /** Paragraphs separated by a blank line. */
  overview: string
  alignment: PsychometricAlignmentPoint[]
  interviewQuestions: string[]
  validityNote: string | null
  model: string
  promptVersion: string
  generatedAtUtc: string
  generatedByUserId: string | null
  /** T2798: version of the vacancy profile the summary used; null = there was none. */
  profileVersion: number | null
  /** T2798: true = the profile changed after the summary was generated. */
  profileOutdated: boolean
  /** T2799: AI note about test integrity (language of the test; shown as is). */
  integrityNote: string | null
  /** T2799: level the summary took into account; null = generated before this feature. */
  integrityLevel: IntegrityLevel | null
}

export interface AssignmentResultSession {
  sessionId: string
  attemptNumber: number
  scoringStatus: AssignmentSessionScoring
  rawScore: number | null
  maxScore: number | null
  /** Fraction 0-1 (unlike the comparison endpoint, which is 0-100). */
  normalizedScore: number | null
  openAnswers: AssignmentOpenAnswer[]
  /** null = technical test or result scored before T2796 (or backend not deployed). */
  interpretation: PsychometricInterpretation | null
  /** null = nobody generated it yet (or it does not apply). */
  aiSummary: PsychometricAiSummary | null
  /** T2798: comparison with the vacancy's expected profile; null = not applicable. */
  profileFit: ProfileFit | null
  /** T2799: riesgo de integridad del intento (chip + motivos). */
  integrityLevel: IntegrityLevel | null
  integrity: IntegritySummary | null
  /**
   * T2799 fase 3: `globalResult.status` del intento. Solo las técnicas lo traen (`null` = no aplica).
   * `final` = sin respuestas pendientes de revisión: ya se puede generar el resumen con IA.
   */
  globalStatus?: "final" | "provisional" | "failed" | null
  /** T2800: cuándo aceptó el consentimiento el candidato; `null` = sin consentimiento registrado. */
  consentAtUtc?: string | null
  consentTextVersion?: string | null
}

export interface AssignmentResult {
  assignmentId: string
  /** CA-12: contexto del resultado. Vacío si el backend aún no lo envía. */
  candidateName?: string | null
  testId?: string | null
  testTitle?: string | null
  testVersionId?: string | null
  kind?: AssessmentKind | null
  vacancyId?: string | null
  vacancyTitle?: string | null
  sessions: AssignmentResultSession[]
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function pickString(
  raw: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = raw[key]
    if (value != null && String(value).trim() !== "") {
      return String(value).trim()
    }
  }
  return null
}

function pickNumberOrNull(
  raw: Record<string, unknown>,
  keys: string[],
): number | null {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === "number" && Number.isFinite(value)) return value
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return null
}

function pickBoolean(
  raw: Record<string, unknown>,
  keys: string[],
): boolean | null {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === "boolean") return value
  }
  return null
}

function pickArray(raw: Record<string, unknown>, keys: string[]): unknown[] {
  for (const key of keys) {
    const value = raw[key]
    if (Array.isArray(value)) return value
  }
  return []
}

export function buildResultsComparisonPath(
  query: ResultsComparisonQuery,
): string {
  const params = new URLSearchParams()
  params.set("vacancyId", query.vacancyId)
  params.set("testId", query.testId)
  if (query.testVersionId) params.set("testVersionId", query.testVersionId)
  params.set("mode", query.mode)
  if (query.mode === "manual") {
    // The key is repeated: candidateIds=a&candidateIds=b
    for (const id of query.candidateIds ?? []) {
      params.append("candidateIds", id)
    }
  }
  if (query.mode === "top" && query.top != null) {
    params.set("top", String(Math.floor(query.top)))
  }
  if (query.orderBy) params.set("orderBy", query.orderBy)
  const search = query.search?.trim()
  if (search) params.set("search", search)
  return `${RESULTS_COMPARISON_PATH}?${params.toString()}`
}

/**
 * True when the query is complete enough to call the backend (it answers 400
 * for manual without candidates and for top without a value >= 1).
 */
export function isResultsComparisonQueryReady(
  query: Partial<ResultsComparisonQuery> | null,
): query is ResultsComparisonQuery {
  if (!query?.vacancyId || !query.testId || !query.mode) return false
  if (query.mode === "manual") return (query.candidateIds?.length ?? 0) > 0
  if (query.mode === "top") {
    return (
      typeof query.top === "number" &&
      Number.isFinite(query.top) &&
      Math.floor(query.top) >= 1
    )
  }
  return true
}

export function normalizeResultsComparisonItem(
  raw: unknown,
): ResultsComparisonItem | null {
  const record = asRecord(raw)
  if (!record) return null
  const candidateProfileId = pickString(record, [
    "candidateProfileId",
    "CandidateProfileId",
  ])
  const assignmentId = pickString(record, ["assignmentId", "AssignmentId"])
  const percent = pickNumberOrNull(record, [
    "bestScorePercent",
    "BestScorePercent",
  ])
  if (!candidateProfileId || !assignmentId || percent == null) return null
  const provisional =
    pickBoolean(record, ["provisional", "Provisional"]) ?? false
  const statusRaw = pickString(record, ["status", "Status"])
  const status: ComparisonItemStatus =
    statusRaw === "pending_review" || provisional ? "pending_review" : "scored"
  return {
    candidateProfileId,
    applicationId: pickString(record, ["applicationId", "ApplicationId"]) ?? "",
    assignmentId,
    sessionId: pickString(record, ["sessionId", "SessionId"]) ?? "",
    candidateName:
      pickString(record, ["candidateName", "CandidateName"]) ?? "—",
    bestScorePercent: percent,
    rawScore: pickNumberOrNull(record, ["rawScore", "RawScore"]) ?? 0,
    maxScore: pickNumberOrNull(record, ["maxScore", "MaxScore"]) ?? 0,
    attempts: Math.max(
      0,
      Math.floor(pickNumberOrNull(record, ["attempts", "Attempts"]) ?? 0),
    ),
    versionNumber: pickNumberOrNull(record, ["versionNumber", "VersionNumber"]) ?? 0,
    provisional,
    status,
    bestSubmittedAt: pickString(record, ["bestSubmittedAt", "BestSubmittedAt"]),
    integrityLevel: normalizeIntegrityLevel(record.integrityLevel ?? record.IntegrityLevel),
  }
}

export function normalizeResultsComparison(
  raw: unknown,
): ResultsComparison | null {
  const root = asRecord(raw)
  if (!root) return null
  const items = pickArray(root, ["items", "Items"])
    .map(normalizeResultsComparisonItem)
    .filter((item): item is ResultsComparisonItem => item != null)
  const summaryRaw = asRecord(root.summary ?? root.Summary) ?? {}
  return {
    testVersionId: pickString(root, ["testVersionId", "TestVersionId"]) ?? "",
    versionNumber: pickNumberOrNull(root, ["versionNumber", "VersionNumber"]) ?? 0,
    summary: {
      count:
        pickNumberOrNull(summaryRaw, ["count", "Count"]) ?? items.length,
      averagePercent: pickNumberOrNull(summaryRaw, [
        "averagePercent",
        "AveragePercent",
      ]),
      bestPercent: pickNumberOrNull(summaryRaw, ["bestPercent", "BestPercent"]),
      pendingReview:
        pickNumberOrNull(summaryRaw, ["pendingReview", "PendingReview"]) ?? 0,
    },
    totalCount:
      pickNumberOrNull(root, ["totalCount", "TotalCount"]) ?? items.length,
    truncated: pickBoolean(root, ["truncated", "Truncated"]) ?? false,
    otherVersionCount:
      pickNumberOrNull(root, ["otherVersionCount", "OtherVersionCount"]) ?? 0,
    items,
  }
}

export async function fetchResultsComparison(
  query: ResultsComparisonQuery,
): Promise<ResultsComparison> {
  const raw = await apiClient.get(buildResultsComparisonPath(query))
  const comparison = normalizeResultsComparison(raw)
  if (!comparison) {
    throw new Error("Respuesta de comparación de resultados inválida")
  }
  return comparison
}

function normalizeScoring(raw: string | null): AssignmentSessionScoring {
  if (!raw) return "other"
  const key = raw.replace(/[\s_-]/g, "").toLowerCase()
  if (key === "scored") return "scored"
  if (key === "pendingmanualreview" || key === "pendingreview") {
    return "pending_review"
  }
  return "other"
}

export function normalizeAssignmentOpenAnswer(
  raw: unknown,
): AssignmentOpenAnswer | null {
  const record = asRecord(raw)
  if (!record) return null
  const answerId = pickString(record, ["answerId", "AnswerId"])
  if (!answerId) return null
  const manualPoints = pickNumberOrNull(record, ["manualPoints", "ManualPoints"])
  const reviewed = pickBoolean(record, ["reviewed", "Reviewed"]) ?? manualPoints != null
  return {
    answerId,
    prompt: pickString(record, ["prompt", "Prompt"]) ?? "",
    text: pickString(record, ["text", "Text"]) ?? "",
    maxPoints: pickNumberOrNull(record, ["maxPoints", "MaxPoints"]) ?? 0,
    manualPoints,
    reviewed,
    // `graded` manda el badge. Sin ese campo (backend anterior) se usa lo de siempre.
    graded: pickBoolean(record, ["graded", "Graded"]) ?? reviewed,
    aiSuggestion: normalizeAiSuggestion(record.aiSuggestion ?? record.AiSuggestion),
  }
}

function normalizeLevel(raw: unknown): PsychometricLevel | null {
  return raw === "low" || raw === "medium" || raw === "high" ? raw : null
}

function normalizeScale(
  raw: unknown,
  allowFacets: boolean,
): PsychometricScale | null {
  const record = asRecord(raw)
  if (!record) return null
  const key = pickString(record, ["key", "Key"])
  const percent = pickNumberOrNull(record, ["percent", "Percent"])
  const level = normalizeLevel(record.level ?? record.Level)
  if (!key || percent == null || !level) return null
  return {
    key,
    displayName: pickString(record, ["displayName", "DisplayName"]) ?? key,
    percent,
    level,
    text: pickString(record, ["text", "Text"]),
    itemCount: pickNumberOrNull(record, ["itemCount", "ItemCount"]) ?? 0,
    facets: allowFacets
      ? pickArray(record, ["facets", "Facets"])
          .map((facet) => normalizeScale(facet, false))
          .filter((f): f is PsychometricScale => f != null)
      : [],
  }
}

export function normalizeInterpretation(
  raw: unknown,
): PsychometricInterpretation | null {
  const record = asRecord(raw)
  if (!record) return null
  const validityRaw = asRecord(record.validity ?? record.Validity)
  if (!validityRaw) return null
  const statusRaw = pickString(validityRaw, ["status", "Status"])
  if (
    statusRaw !== "reliable" &&
    statusRaw !== "caution" &&
    statusRaw !== "incomplete"
  ) {
    return null
  }
  const flags = pickArray(validityRaw, ["flags", "Flags"])
    .map((item): PsychometricValidityFlag | null => {
      const flag = asRecord(item)
      const code = flag ? pickString(flag, ["code", "Code"]) : null
      if (!flag || !code) return null
      return {
        code,
        value: pickNumberOrNull(flag, ["value", "Value"]) ?? 0,
        threshold: pickNumberOrNull(flag, ["threshold", "Threshold"]) ?? 0,
      }
    })
    .filter((f): f is PsychometricValidityFlag => f != null)
  return {
    validity: { status: statusRaw, neverDisqualifies: true, flags },
    traits: pickArray(record, ["traits", "Traits"])
      .map((trait) => normalizeScale(trait, true))
      .filter((t): t is PsychometricScale => t != null),
  }
}

function normalizeTechnicalIntegrityQuestion(raw: unknown): TechnicalIntegrityQuestion | null {
  const q = asRecord(raw)
  if (!q) return null
  const order = pickNumberOrNull(q, ["order", "Order"])
  if (order == null) return null
  const count = (keys: string[]) => Math.max(0, pickNumberOrNull(q, keys) ?? 0)
  return {
    order,
    prompt: pickString(q, ["prompt", "Prompt"]) ?? "",
    earned: pickNumberOrNull(q, ["earned", "Earned"]),
    max: pickNumberOrNull(q, ["max", "Max"]),
    awayCount: count(["awayCount", "AwayCount"]),
    awaySeconds: count(["awaySeconds", "AwaySeconds"]),
    copies: count(["copies", "Copies"]),
    pastes: count(["pastes", "Pastes"]),
    pastedChars: count(["pastedChars", "PastedChars"]),
    pastedShare: Math.min(1, count(["pastedShare", "PastedShare"])),
    flagged: pickBoolean(q, ["flagged", "Flagged"]) ?? false,
  }
}

function normalizeGlobalStatus(raw: unknown): "final" | "provisional" | "failed" | null {
  const status = asRecord(raw)?.status
  return status === "final" || status === "provisional" || status === "failed" ? status : null
}

export function normalizeAiSummary(raw: unknown): PsychometricAiSummary | null {
  const record = asRecord(raw)
  if (!record) return null
  const overview = pickString(record, ["overview", "Overview"])
  if (!overview) return null
  const alignment = pickArray(record, ["alignment", "Alignment"])
    .map((item): PsychometricAlignmentPoint | null => {
      const point = asRecord(item)
      if (!point) return null
      const kind = pickString(point, ["kind", "Kind"])
      const level = normalizeLevel(point.level ?? point.Level)
      const percent = pickNumberOrNull(point, ["percent", "Percent"])
      if (
        (kind !== "strength" && kind !== "explore") ||
        !level ||
        percent == null
      ) {
        return null
      }
      return {
        scaleKey: pickString(point, ["scaleKey", "ScaleKey"]) ?? "",
        displayName: pickString(point, ["displayName", "DisplayName"]) ?? "",
        percent,
        level,
        kind,
        text: pickString(point, ["text", "Text"]) ?? "",
      }
    })
    .filter((p): p is PsychometricAlignmentPoint => p != null)
  return {
    kind: pickString(record, ["kind", "Kind"]) === "technical" ? "technical" : "psychometric",
    integrityQuestions: pickArray(record, ["integrityQuestions", "IntegrityQuestions"])
      .map(normalizeTechnicalIntegrityQuestion)
      .filter((q): q is TechnicalIntegrityQuestion => q != null),
    isAiGenerated: true,
    validityStatus:
      pickString(record, ["validityStatus", "ValidityStatus"]) === "caution"
        ? "caution"
        : "reliable",
    overview,
    alignment,
    interviewQuestions: pickArray(record, [
      "interviewQuestions",
      "InterviewQuestions",
    ]).filter((q): q is string => typeof q === "string" && q.trim() !== ""),
    validityNote: pickString(record, ["validityNote", "ValidityNote"]),
    model: pickString(record, ["model", "Model"]) ?? "",
    promptVersion: pickString(record, ["promptVersion", "PromptVersion"]) ?? "",
    generatedAtUtc:
      pickString(record, ["generatedAtUtc", "GeneratedAtUtc"]) ?? "",
    generatedByUserId: pickString(record, [
      "generatedByUserId",
      "GeneratedByUserId",
    ]),
    profileVersion: pickNumberOrNull(record, [
      "profileVersion",
      "ProfileVersion",
    ]),
    profileOutdated:
      pickBoolean(record, ["profileOutdated", "ProfileOutdated"]) ?? false,
    integrityNote: pickString(record, ["integrityNote", "IntegrityNote"]),
    integrityLevel: normalizeIntegrityLevel(record.integrityLevel ?? record.IntegrityLevel),
  }
}

export function normalizeAssignmentResult(
  raw: unknown,
): AssignmentResult | null {
  const root = asRecord(raw)
  if (!root) return null
  const assignmentId = pickString(root, ["assignmentId", "AssignmentId"])
  if (!assignmentId) return null
  const sessions = pickArray(root, ["sessions", "Sessions"])
    .map((item): AssignmentResultSession | null => {
      const record = asRecord(item)
      if (!record) return null
      const sessionId = pickString(record, ["sessionId", "SessionId"])
      if (!sessionId) return null
      return {
        sessionId,
        attemptNumber:
          pickNumberOrNull(record, ["attemptNumber", "AttemptNumber"]) ?? 0,
        scoringStatus: normalizeScoring(
          pickString(record, ["scoringStatus", "ScoringStatus"]),
        ),
        rawScore: pickNumberOrNull(record, ["rawScore", "RawScore"]),
        maxScore: pickNumberOrNull(record, ["maxScore", "MaxScore"]),
        normalizedScore: pickNumberOrNull(record, [
          "normalizedScore",
          "NormalizedScore",
        ]),
        openAnswers: pickArray(record, ["openAnswers", "OpenAnswers"])
          .map(normalizeAssignmentOpenAnswer)
          .filter((a): a is AssignmentOpenAnswer => a != null),
        interpretation: normalizeInterpretation(
          record.interpretation ?? record.Interpretation,
        ),
        aiSummary: normalizeAiSummary(record.aiSummary ?? record.AiSummary),
        profileFit: normalizeProfileFit(record.profileFit ?? record.ProfileFit),
        integrityLevel: normalizeIntegrityLevel(
          record.integrityLevel ?? record.IntegrityLevel,
        ),
        integrity: normalizeIntegritySummary(record.integrity ?? record.Integrity),
        globalStatus: normalizeGlobalStatus(record.globalResult ?? record.GlobalResult),
        consentAtUtc: pickString(record, ["consentAtUtc", "ConsentAtUtc"]),
        consentTextVersion: pickString(record, ["consentTextVersion", "ConsentTextVersion"]),
      }
    })
    .filter((s): s is AssignmentResultSession => s != null)
  const kindRaw = pickString(root, ["kind", "Kind"])
  return {
    assignmentId,
    candidateName: pickString(root, ["candidateName", "CandidateName"]),
    testId: pickString(root, ["testId", "TestId"]),
    testTitle: pickString(root, ["testTitle", "TestTitle"]),
    testVersionId: pickString(root, ["testVersionId", "TestVersionId"]),
    kind: kindRaw === "technical" || kindRaw === "psychometric" ? kindRaw : null,
    vacancyId: pickString(root, ["vacancyId", "VacancyId"]),
    vacancyTitle: pickString(root, ["vacancyTitle", "VacancyTitle"]),
    sessions,
  }
}

export async function fetchAssignmentResult(
  assignmentId: string,
): Promise<AssignmentResult> {
  const raw = await apiClient.get(
    `${ASSESSMENTS_PATH}/assignments/${encodeURIComponent(assignmentId)}/result`,
  )
  const result = normalizeAssignmentResult(raw)
  if (!result) throw new Error("Respuesta de resultado inválida")
  return result
}

export type AiSummaryErrorKind =
  | "not_found"
  | "conflict"
  | "ai_failed"
  | "generic"

/** Classifies by HTTP status only: the backend `message` is English, for logs. */
export function classifyAiSummaryError(error: unknown): AiSummaryErrorKind {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? (error as ApiClientError).status
      : null
  if (status === 404) return "not_found"
  if (status === 409) return "conflict"
  if (status === 503) return "ai_failed"
  return "generic"
}

/**
 * Generates (or regenerates) the AI summary of the latest submitted attempt.
 * Slow (a model is behind it) and billed per call: only call it from a click.
 */
export async function generateAssignmentAiSummary(
  assignmentId: string,
): Promise<PsychometricAiSummary> {
  const raw = await apiClient.post(
    `${ASSESSMENTS_PATH}/assignments/${encodeURIComponent(assignmentId)}/ai-summary`,
    undefined,
  )
  const summary = normalizeAiSummary(raw)
  if (!summary) throw new Error("Respuesta de resumen con IA inválida")
  return summary
}

export const PSYCHOMETRIC_RESPONDENTS_PATH = `${RESULTS_COMPARISON_PATH}/psychometric`

/** There is no score ordering: personality tests have no ranking. */
export type PsychometricRespondentsOrderBy =
  | "date_desc"
  | "name_asc"
  | "name_desc"

export const PSYCHOMETRIC_ORDER_OPTIONS: readonly PsychometricRespondentsOrderBy[] =
  ["date_desc", "name_asc", "name_desc"]

export const PSYCHOMETRIC_DEFAULT_PAGE_SIZE = 20

export interface PsychometricRespondentsQuery {
  vacancyId: string
  testId: string
  testVersionId?: string | null
  orderBy?: PsychometricRespondentsOrderBy
  search?: string | null
  page?: number
  pageSize?: number
}

export interface PsychometricRespondentItem {
  candidateProfileId: string
  applicationId: string
  /** Use it for `/result` and `/ai-summary`. */
  assignmentId: string
  sessionId: string
  candidateName: string
  attempts: number
  lastSubmittedAt: string | null
  status: ComparisonItemStatus
  /** null = scored before T2796. */
  validityStatus: PsychometricValidityStatus | null
  hasAiSummary: boolean
  /** T2798: counts only; null = not applicable. Never used to sort. */
  profileFit: ProfileFitCounts | null
  /** T2799: riesgo de integridad; informativo. */
  integrityLevel: IntegrityLevel | null
}

export interface PsychometricRespondents {
  testVersionId: string
  versionNumber: number
  totalCount: number
  truncated: boolean
  page: number
  pageSize: number
  items: PsychometricRespondentItem[]
}

export function buildPsychometricRespondentsPath(
  query: PsychometricRespondentsQuery,
): string {
  const params = new URLSearchParams()
  params.set("vacancyId", query.vacancyId)
  params.set("testId", query.testId)
  if (query.testVersionId) params.set("testVersionId", query.testVersionId)
  if (query.orderBy) params.set("orderBy", query.orderBy)
  const search = query.search?.trim()
  if (search) params.set("search", search)
  if (query.page != null) params.set("page", String(Math.floor(query.page)))
  if (query.pageSize != null) {
    params.set("pageSize", String(Math.floor(query.pageSize)))
  }
  return `${PSYCHOMETRIC_RESPONDENTS_PATH}?${params.toString()}`
}

export function normalizePsychometricRespondentItem(
  raw: unknown,
): PsychometricRespondentItem | null {
  const record = asRecord(raw)
  if (!record) return null
  const assignmentId = pickString(record, ["assignmentId", "AssignmentId"])
  const candidateProfileId = pickString(record, [
    "candidateProfileId",
    "CandidateProfileId",
  ])
  if (!assignmentId || !candidateProfileId) return null
  const validityRaw = pickString(record, ["validityStatus", "ValidityStatus"])
  const statusRaw = pickString(record, ["status", "Status"])
  return {
    candidateProfileId,
    applicationId: pickString(record, ["applicationId", "ApplicationId"]) ?? "",
    assignmentId,
    sessionId: pickString(record, ["sessionId", "SessionId"]) ?? "",
    candidateName:
      pickString(record, ["candidateName", "CandidateName"]) ?? "—",
    attempts: Math.max(
      0,
      Math.floor(pickNumberOrNull(record, ["attempts", "Attempts"]) ?? 0),
    ),
    lastSubmittedAt: pickString(record, ["lastSubmittedAt", "LastSubmittedAt"]),
    status: statusRaw === "pending_review" ? "pending_review" : "scored",
    validityStatus:
      validityRaw === "reliable" ||
      validityRaw === "caution" ||
      validityRaw === "incomplete"
        ? validityRaw
        : null,
    hasAiSummary: pickBoolean(record, ["hasAiSummary", "HasAiSummary"]) ?? false,
    profileFit: normalizeProfileFitCounts(
      record.profileFit ?? record.ProfileFit,
    ),
    integrityLevel: normalizeIntegrityLevel(record.integrityLevel ?? record.IntegrityLevel),
  }
}

export function normalizePsychometricRespondents(
  raw: unknown,
): PsychometricRespondents | null {
  const root = asRecord(raw)
  if (!root) return null
  const items = pickArray(root, ["items", "Items"])
    .map(normalizePsychometricRespondentItem)
    .filter((item): item is PsychometricRespondentItem => item != null)
  return {
    testVersionId: pickString(root, ["testVersionId", "TestVersionId"]) ?? "",
    versionNumber:
      pickNumberOrNull(root, ["versionNumber", "VersionNumber"]) ?? 0,
    totalCount:
      pickNumberOrNull(root, ["totalCount", "TotalCount"]) ?? items.length,
    truncated: pickBoolean(root, ["truncated", "Truncated"]) ?? false,
    page: pickNumberOrNull(root, ["page", "Page"]) ?? 1,
    pageSize:
      pickNumberOrNull(root, ["pageSize", "PageSize"]) ??
      PSYCHOMETRIC_DEFAULT_PAGE_SIZE,
    items,
  }
}

export async function fetchPsychometricRespondents(
  query: PsychometricRespondentsQuery,
): Promise<PsychometricRespondents> {
  const raw = await apiClient.get(buildPsychometricRespondentsPath(query))
  const respondents = normalizePsychometricRespondents(raw)
  if (!respondents) throw new Error("Respuesta de candidatos inválida")
  return respondents
}

export type PsychometricRespondentsErrorKind =
  | "invalid_order"
  | "not_found"
  | "generic"

/** By status only: the backend message is English, for logs. */
export function classifyPsychometricRespondentsError(
  error: unknown,
): PsychometricRespondentsErrorKind {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? (error as ApiClientError).status
      : null
  if (status === 400) return "invalid_order"
  if (status === 404) return "not_found"
  return "generic"
}

/** Grades an open answer. The backend answers with the recalculated `/result`. */
export async function reviewOpenAnswer(
  answerId: string,
  manualPoints: number,
): Promise<AssignmentResult> {
  const raw = await apiClient.post(
    `${ASSESSMENTS_PATH}/answers/${encodeURIComponent(answerId)}/review`,
    { manualPoints },
  )
  const result = normalizeAssignmentResult(raw)
  if (!result) throw new Error("Respuesta de calificación inválida")
  return result
}

/**
 * 400/404 carry `{ message }`; 401/403 come with an empty body, so those (and
 * anything else) fall back to the translated generic message.
 */
export function resolveResultsComparisonErrorMessage(
  error: unknown,
  genericMessage: string,
): string {
  if (typeof error === "object" && error !== null && "body" in error) {
    const status = (error as ApiClientError).status
    if (status === 400 || status === 404) {
      const body = asRecord((error as ApiClientError).body)
      const message = body ? pickString(body, ["message", "Message"]) : null
      if (message) return message
    }
  }
  return genericMessage
}

/** T2799 fase 2: línea de tiempo de integridad. Sin `sessionId` el back devuelve el último intento. */
export async function fetchIntegrityTimeline(
  assignmentId: string,
  sessionId?: string | null,
): Promise<IntegrityTimeline> {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ""
  const raw = await apiClient.get(
    `${ASSESSMENTS_PATH}/assignments/${encodeURIComponent(assignmentId)}/integrity-timeline${query}`,
  )
  const timeline = normalizeIntegrityTimeline(raw)
  if (!timeline) throw new Error("Respuesta de línea de tiempo inválida")
  return timeline
}

export type IntegrityTimelineErrorKind = "not_found" | "technical_only" | "generic"

/**
 * 404 `not_found`: la asignación o el intento no existen, o no hay acceso a la empresa.
 * 409 `integrity_timeline_technical_only`: la prueba no es técnica.
 */
export function classifyIntegrityTimelineError(error: unknown): IntegrityTimelineErrorKind {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? (error as ApiClientError).status
      : null
  if (status === 404) return "not_found"
  if (status === 409) return "technical_only"
  return "generic"
}


const webcamPath = (assignmentId: string) =>
  `${ASSESSMENTS_PATH}/assignments/${encodeURIComponent(assignmentId)}/webcam-snapshots`

/** Fotos de la cámara de un intento; sin `sessionId` devuelve el último intento. */
export async function fetchWebcamSnapshots(
  assignmentId: string,
  sessionId?: string | null,
): Promise<WebcamSnapshotList> {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ""
  const list = normalizeWebcamSnapshotList(await apiClient.get(`${webcamPath(assignmentId)}${query}`))
  if (!list) throw new Error("Respuesta de fotos de cámara inválida")
  return list
}

/**
 * Imagen de una foto como `Blob` (la respuesta es `image/*` con `no-store`). Va por el BFF con la
 * sesión del reclutador: una `<img src>` directa no llevaría la autenticación.
 */
export async function fetchWebcamSnapshotBlob(
  assignmentId: string,
  snapshotId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await fetch(resolveBffUrl(`${webcamPath(assignmentId)}/${encodeURIComponent(snapshotId)}`), {
    method: "GET",
    credentials: "include",
    signal,
  })
  if (!response.ok) {
    const error = new Error(`Foto no disponible (${response.status})`) as ApiClientError
    error.status = response.status
    throw error
  }
  return response.blob()
}
