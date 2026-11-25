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
  lock: ReviewLock | null
  lastSaved: ReviewLastSaved | null
}

export type ReviewStatus = "pending" | "finalized"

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
    lock: normalizeLock(record.lock),
    lastSaved: normalizeLastSaved(record.lastSaved),
  }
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
