import { apiClient, type ApiClientError } from "@/lib/api"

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
  manualPoints: number | null
  reviewed: boolean
}

export type AssignmentSessionScoring = "scored" | "pending_review" | "other"

export interface AssignmentResultSession {
  sessionId: string
  attemptNumber: number
  scoringStatus: AssignmentSessionScoring
  rawScore: number | null
  maxScore: number | null
  /** Fraction 0-1 (unlike the comparison endpoint, which is 0-100). */
  normalizedScore: number | null
  openAnswers: AssignmentOpenAnswer[]
}

export interface AssignmentResult {
  assignmentId: string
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
  return {
    answerId,
    prompt: pickString(record, ["prompt", "Prompt"]) ?? "",
    text: pickString(record, ["text", "Text"]) ?? "",
    maxPoints: pickNumberOrNull(record, ["maxPoints", "MaxPoints"]) ?? 0,
    manualPoints,
    reviewed:
      pickBoolean(record, ["reviewed", "Reviewed"]) ?? manualPoints != null,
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
      }
    })
    .filter((s): s is AssignmentResultSession => s != null)
  return { assignmentId, sessions }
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
