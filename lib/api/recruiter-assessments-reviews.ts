import { apiClient, type ApiClientError } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  fetchHeaderPagedList,
  type HeaderPagedResult,
} from "@/lib/api/query-paging"

const REVIEWS_PATH = "/api/recruiter/assessments/reviews"

export const REVIEW_QUEUE_PAGE_SIZE = 20
export const REVIEW_COMMENT_MAX_LENGTH = 4000

export interface ReviewLock {
  userName: string
  isMine: boolean
}

export interface ReviewLastSaved {
  userName: string
  atUtc: string
}

/** T2855: estado de la calificación con IA de un intento; `null` = no hubo IA. */
export type AiGradingStatus = "queued" | "running" | "completed" | "failed"

const AI_GRADING_STATUSES: ReadonlySet<string> = new Set(["queued", "running", "completed", "failed"])

/** Mientras la IA trabaja conviene refrescar la cola (cada 10–15 s). */
export const AI_GRADING_REFRESH_MS = 12_000

export function isAiGradingActive(status: AiGradingStatus | null | undefined): boolean {
  return status === "queued" || status === "running"
}

export interface ReviewQueueItem {
  sessionId: string
  candidateName: string
  candidateEmail: string
  vacancyId: string | null
  vacancyTitle: string
  assessmentTitle: string
  versionNumber: number
  attemptNumber: number
  openCount: number
  gradedCount: number
  submittedAtUtc: string | null
  /** T2855. */
  aiGradingStatus?: AiGradingStatus | null
  lock: ReviewLock | null
  lastSaved: ReviewLastSaved | null
}

export type ReviewStatus = "pending" | "finalized"

/**
 * T2855: sugerencia de la IA para una respuesta abierta. Solo para RRHH, nunca para el candidato.
 * `accepted`: ya cuenta como calificada. `needs_review` / `not_graded`: RRHH pone la nota.
 */
export type AiSuggestionStatus = "accepted" | "needs_review" | "not_graded"
export type AiCriterionMet = "met" | "partial" | "not_met"

export interface ReviewAiCriterion {
  criterion: string
  met: AiCriterionMet
}

export interface ReviewAiSuggestion {
  status: AiSuggestionStatus
  /** Con `accepted`: `empty_answer` o `null`; `needs_review`: `low_confidence` o `model_flagged`; etc. */
  reason: string | null
  /** Puntos sugeridos (0..maxPoints); `null` si `not_graded`. */
  points: number | null
  /** Texto de la IA, máx. 600 caracteres. */
  justification: string | null
  /** 0–1. */
  confidence: number | null
  criteria: ReviewAiCriterion[]
  gradedAtUtc: string | null
}

export interface ReviewAnswer {
  answerId: string
  sortOrder: number
  prompt: string
  text: string | null
  rubric: string | null
  maxPoints: number | null
  points: number | null
  comment: string | null
  checked: boolean
  reviewed: boolean
  graded: boolean
  /** T2855: `null` = la respuesta no pasó por IA. */
  aiSuggestion?: ReviewAiSuggestion | null
}

export interface ReviewDetail {
  sessionId: string
  status: ReviewStatus
  candidateName: string
  vacancyTitle: string
  assessmentTitle: string
  versionNumber: number
  category: string
  isPsychometric: boolean
  instructions: string | null
  openCount: number
  gradedCount: number
  lock: ReviewLock | null
  lastSaved: ReviewLastSaved | null
  answers: ReviewAnswer[]
}

export interface ReviewAnswerInput {
  answerId: string
  points?: number | null
  comment?: string | null
  checked?: boolean
}

export interface ListReviewQueueFilters {
  search?: string
  vacancyId?: string | null
  page?: number
  pageSize?: number
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function pickString(raw: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = raw[key]
    if (value != null && String(value).trim() !== "") return String(value)
  }
  return null
}

function pickNumber(raw: Record<string, unknown>, key: string): number | null {
  const value = raw[key]
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function normalizeLock(raw: unknown): ReviewLock | null {
  const record = asRecord(raw)
  if (!record) return null
  return {
    userName: pickString(record, ["userName"]) ?? "",
    isMine: record.isMine === true,
  }
}

function normalizeLastSaved(raw: unknown): ReviewLastSaved | null {
  const record = asRecord(raw)
  if (!record) return null
  const atUtc = pickString(record, ["atUtc"])
  if (!atUtc) return null
  return { userName: pickString(record, ["userName"]) ?? "", atUtc }
}

export function normalizeReviewQueueItem(raw: unknown): ReviewQueueItem | null {
  const record = asRecord(raw)
  if (!record) return null
  const sessionId = pickString(record, ["sessionId"])
  if (!sessionId) return null
  return {
    sessionId,
    candidateName: pickString(record, ["candidateName"]) ?? "",
    candidateEmail: pickString(record, ["candidateEmail"]) ?? "",
    vacancyId: pickString(record, ["vacancyId"]),
    vacancyTitle: pickString(record, ["vacancyTitle"]) ?? "",
    assessmentTitle: pickString(record, ["assessmentTitle"]) ?? "",
    versionNumber: pickNumber(record, "versionNumber") ?? 1,
    attemptNumber: pickNumber(record, "attemptNumber") ?? 1,
    openCount: pickNumber(record, "openCount") ?? 0,
    gradedCount: pickNumber(record, "gradedCount") ?? 0,
    submittedAtUtc: pickString(record, ["submittedAtUtc"]),
    aiGradingStatus: normalizeAiGradingStatus(record.aiGradingStatus),
    lock: normalizeLock(record.lock),
    lastSaved: normalizeLastSaved(record.lastSaved),
  }
}

export function normalizeAiGradingStatus(value: unknown): AiGradingStatus | null {
  return typeof value === "string" && AI_GRADING_STATUSES.has(value) ? (value as AiGradingStatus) : null
}

const CRITERION_MET: ReadonlySet<string> = new Set(["met", "partial", "not_met"])

/** Un estado desconocido se trata como `not_graded`: nunca cuenta como calificada por la IA. */
export function normalizeAiSuggestion(raw: unknown): ReviewAiSuggestion | null {
  const record = asRecord(raw)
  if (!record) return null
  const status: AiSuggestionStatus =
    record.status === "accepted" || record.status === "needs_review" ? record.status : "not_graded"
  const criteria: ReviewAiCriterion[] = []
  for (const item of Array.isArray(record.criteria) ? record.criteria : []) {
    const c = asRecord(item)
    const criterion = c ? pickString(c, ["criterion"]) : null
    if (!c || !criterion) continue
    criteria.push({
      criterion,
      met: typeof c.met === "string" && CRITERION_MET.has(c.met) ? (c.met as AiCriterionMet) : "not_met",
    })
  }
  const confidence = pickNumber(record, "confidence")
  return {
    status,
    reason: pickString(record, ["reason"]),
    points: status === "not_graded" ? null : pickNumber(record, "points"),
    justification: typeof record.justification === "string" && record.justification.trim() ? record.justification : null,
    confidence: confidence == null ? null : Math.min(1, Math.max(0, confidence)),
    criteria,
    gradedAtUtc: pickString(record, ["gradedAtUtc"]),
  }
}

/** Un criterio es una línea corta; si no lo es, se recorta con elipsis. */
export function truncateCriterion(text: string, max = 160): string {
  const clean = text.trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

function normalizeAnswer(raw: unknown): ReviewAnswer | null {
  const record = asRecord(raw)
  if (!record) return null
  const answerId = pickString(record, ["answerId"])
  if (!answerId) return null
  return {
    answerId,
    sortOrder: pickNumber(record, "sortOrder") ?? 0,
    prompt: pickString(record, ["prompt"]) ?? "",
    text: typeof record.text === "string" ? record.text : null,
    rubric: pickString(record, ["rubric"]),
    maxPoints: pickNumber(record, "maxPoints"),
    points: pickNumber(record, "points"),
    comment: typeof record.comment === "string" ? record.comment : null,
    checked: record.checked === true,
    reviewed: record.reviewed === true,
    graded: record.graded === true,
    aiSuggestion: normalizeAiSuggestion(record.aiSuggestion),
  }
}

export function normalizeReviewDetail(raw: unknown): ReviewDetail | null {
  const record = asRecord(raw)
  if (!record) return null
  const sessionId = pickString(record, ["sessionId"])
  if (!sessionId) return null
  const category = pickString(record, ["category"]) ?? ""
  const answersRaw = Array.isArray(record.answers) ? record.answers : []
  const answers = answersRaw
    .map(normalizeAnswer)
    .filter((item): item is ReviewAnswer => item != null)
    .sort((a, b) => a.sortOrder - b.sortOrder)
  return {
    sessionId,
    status:
      String(record.status ?? "").toLowerCase() === "finalized"
        ? "finalized"
        : "pending",
    candidateName: pickString(record, ["candidateName"]) ?? "",
    vacancyTitle: pickString(record, ["vacancyTitle"]) ?? "",
    assessmentTitle: pickString(record, ["assessmentTitle"]) ?? "",
    versionNumber: pickNumber(record, "versionNumber") ?? 1,
    category,
    isPsychometric: category.toLowerCase() === "psychometric",
    instructions: pickString(record, ["instructions"]),
    openCount: pickNumber(record, "openCount") ?? answers.length,
    gradedCount: pickNumber(record, "gradedCount") ?? 0,
    lock: normalizeLock(record.lock),
    lastSaved: normalizeLastSaved(record.lastSaved),
    answers,
  }
}

function reviewPath(sessionId: string, suffix = ""): string {
  const id = String(sessionId ?? "").trim()
  if (!id) throw new Error("sessionId required")
  return `${REVIEWS_PATH}/${encodeURIComponent(id)}${suffix}`
}

function requireDetail(raw: unknown): ReviewDetail {
  const detail = normalizeReviewDetail(raw)
  if (!detail) throw new Error("Respuesta de revisión inválida")
  return detail
}

export function getReviewApiStatus(error: unknown): number | null {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as ApiClientError).status
    return typeof status === "number" ? status : null
  }
  return null
}

/** Backend `{ message }` first, then the generic API message, then the fallback. */
export function resolveReviewErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (typeof error === "object" && error !== null && "body" in error) {
    const body = asRecord((error as ApiClientError).body)
    const message = body ? pickString(body, ["message", "Message"]) : null
    if (message) return message
  }
  const apiMessage = getApiErrorMessage(error)
  if (apiMessage && apiMessage !== "Error desconocido") return apiMessage
  return fallback
}

/** `missingAnswerIds` from a 400 on complete. */
export function getReviewMissingAnswerIds(error: unknown): string[] {
  if (typeof error !== "object" || error === null || !("body" in error)) {
    return []
  }
  const body = asRecord((error as ApiClientError).body)
  const ids = body?.missingAnswerIds
  return Array.isArray(ids) ? ids.map((id) => String(id)) : []
}

export async function listReviewQueue(
  filters: ListReviewQueueFilters = {},
): Promise<HeaderPagedResult<ReviewQueueItem>> {
  const params = new URLSearchParams()
  params.set("search", filters.search?.trim() ?? "")
  params.set("vacancyId", filters.vacancyId ?? "")
  const page = await fetchHeaderPagedList(`${REVIEWS_PATH}?${params}`, {
    page: filters.page ?? 1,
    pageSize: Math.min(filters.pageSize ?? REVIEW_QUEUE_PAGE_SIZE, 50),
  })
  const items = page.items
    .map(normalizeReviewQueueItem)
    .filter((item): item is ReviewQueueItem => item != null)
  return { ...page, items }
}

export async function getReview(sessionId: string): Promise<ReviewDetail> {
  return requireDetail(await apiClient.get(reviewPath(sessionId)))
}

export async function lockReview(sessionId: string): Promise<void> {
  await apiClient.post(reviewPath(sessionId, "/lock"), {})
}

export async function unlockReview(sessionId: string): Promise<void> {
  await apiClient.delete(reviewPath(sessionId, "/lock"))
}

export async function saveReviewDraft(
  sessionId: string,
  answers: ReviewAnswerInput[],
): Promise<ReviewDetail> {
  return requireDetail(
    await apiClient.put(reviewPath(sessionId, "/draft"), { answers }),
  )
}

export async function completeReview(sessionId: string): Promise<void> {
  await apiClient.post(reviewPath(sessionId, "/complete"), {})
}

export async function reopenReview(sessionId: string): Promise<void> {
  await apiClient.post(reviewPath(sessionId, "/reopen"), {})
}
