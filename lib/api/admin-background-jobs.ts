import { apiClient } from "@/lib/api"

const BACKGROUND_JOBS_BASE_PATH = "/api/admin/background-jobs"

export interface FailedBackgroundJob {
  jobId: string
  jobName: string
  failedAtUtc: string | null
  exceptionType: string | null
  reason: string | null
}

export interface FailedBackgroundJobsPage {
  page: number
  pageSize: number
  totalCount: number
  items: FailedBackgroundJob[]
}

export interface RetryBackgroundJobResult {
  jobId: string
  status: string
}

export type BackgroundJobHistoryStatus =
  | "Succeeded"
  | "Enqueued"
  | "Processing"
  | "Scheduled"
  | "Failed"
  | "Unknown"

export interface BackgroundJobRetryHistoryItem {
  id: string
  jobId: string
  jobName: string
  originalFailedAtUtc: string | null
  originalExceptionType: string | null
  originalReason: string | null
  retriedByUserId: string | null
  retriedByEmail: string | null
  retriedAtUtc: string | null
  currentStatus: BackgroundJobHistoryStatus
  resolvedAtUtc: string | null
}

export interface BackgroundJobRetryHistoryPage {
  page: number
  pageSize: number
  totalCount: number
  items: BackgroundJobRetryHistoryItem[]
}

/**
 * Clasificación de errores del contrato de Jobs en segundo plano.
 * `disabled` (503) es un estado informativo, no un fallo inesperado.
 */
export type BackgroundJobsErrorKind =
  | "invalid"
  | "notFound"
  | "conflict"
  | "disabled"
  | "generic"

export interface FailedBackgroundJobsQuery {
  page: number
  pageSize: number
}

const ERROR_KIND_BY_STATUS: Record<number, BackgroundJobsErrorKind> = {
  400: "invalid",
  404: "notFound",
  409: "conflict",
  503: "disabled",
}

function toStringValue(value: unknown): string {
  if (value == null) return ""
  return String(value).trim()
}

function toOptionalStringValue(value: unknown): string | null {
  const normalized = toStringValue(value)
  return normalized === "" ? null : normalized
}

function toPositiveIntValue(value: unknown, fallback: number): number {
  const parsed = typeof value === "string" ? Number(value) : value
  if (typeof parsed === "number" && Number.isInteger(parsed) && parsed > 0) {
    return parsed
  }
  return fallback
}

function toNonNegativeIntValue(value: unknown, fallback: number): number {
  const parsed = typeof value === "string" ? Number(value) : value
  if (typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0) {
    return parsed
  }
  return fallback
}

export function mapFailedBackgroundJob(raw: unknown): FailedBackgroundJob | null {
  if (raw == null || typeof raw !== "object") return null
  const item = raw as Record<string, unknown>
  const jobId = toStringValue(item.jobId ?? item.job_id)
  if (!jobId) return null

  return {
    jobId,
    jobName: toStringValue(item.jobName ?? item.job_name),
    failedAtUtc: toOptionalStringValue(item.failedAtUtc ?? item.failed_at_utc),
    exceptionType: toOptionalStringValue(item.exceptionType ?? item.exception_type),
    reason: toOptionalStringValue(item.reason),
  }
}

export function mapFailedBackgroundJobsPage(
  raw: unknown,
  requested: FailedBackgroundJobsQuery,
): FailedBackgroundJobsPage {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const items = Array.isArray(item.items)
    ? item.items
        .map(mapFailedBackgroundJob)
        .filter((job): job is FailedBackgroundJob => job != null)
    : []

  return {
    page: toPositiveIntValue(item.page, requested.page),
    pageSize: toPositiveIntValue(item.pageSize ?? item.page_size, requested.pageSize),
    totalCount: toNonNegativeIntValue(item.totalCount ?? item.total_count, items.length),
    items,
  }
}

export function mapRetryBackgroundJobResult(
  raw: unknown,
  requestedJobId: string,
): RetryBackgroundJobResult {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  return {
    jobId: toStringValue(item.jobId ?? item.job_id) || requestedJobId,
    status: toStringValue(item.status) || "Enqueued",
  }
}

const HISTORY_STATUS_BY_LOWER: Record<string, BackgroundJobHistoryStatus> = {
  succeeded: "Succeeded",
  enqueued: "Enqueued",
  processing: "Processing",
  scheduled: "Scheduled",
  failed: "Failed",
  unknown: "Unknown",
}

function normalizeHistoryStatus(value: unknown): BackgroundJobHistoryStatus {
  const key = toStringValue(value).toLowerCase()
  return HISTORY_STATUS_BY_LOWER[key] ?? "Unknown"
}

export function mapBackgroundJobRetryHistoryItem(
  raw: unknown,
): BackgroundJobRetryHistoryItem | null {
  if (raw == null || typeof raw !== "object") return null
  const item = raw as Record<string, unknown>
  const jobId = toStringValue(item.jobId ?? item.job_id)
  const id = toStringValue(item.id) || jobId
  if (!id || !jobId) return null

  return {
    id,
    jobId,
    jobName: toStringValue(item.jobName ?? item.job_name),
    originalFailedAtUtc: toOptionalStringValue(
      item.originalFailedAtUtc ?? item.original_failed_at_utc,
    ),
    originalExceptionType: toOptionalStringValue(
      item.originalExceptionType ?? item.original_exception_type,
    ),
    originalReason: toOptionalStringValue(
      item.originalReason ?? item.original_reason,
    ),
    retriedByUserId: toOptionalStringValue(
      item.retriedByUserId ?? item.retried_by_user_id,
    ),
    retriedByEmail: toOptionalStringValue(
      item.retriedByEmail ?? item.retried_by_email,
    ),
    retriedAtUtc: toOptionalStringValue(
      item.retriedAtUtc ?? item.retried_at_utc,
    ),
    currentStatus: normalizeHistoryStatus(
      item.currentStatus ?? item.current_status,
    ),
    resolvedAtUtc: toOptionalStringValue(
      item.resolvedAtUtc ?? item.resolved_at_utc,
    ),
  }
}

export function mapBackgroundJobRetryHistoryPage(
  raw: unknown,
  requested: FailedBackgroundJobsQuery,
): BackgroundJobRetryHistoryPage {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const items = Array.isArray(item.items)
    ? item.items
        .map(mapBackgroundJobRetryHistoryItem)
        .filter((entry): entry is BackgroundJobRetryHistoryItem => entry != null)
    : []

  return {
    page: toPositiveIntValue(item.page, requested.page),
    pageSize: toPositiveIntValue(item.pageSize ?? item.page_size, requested.pageSize),
    totalCount: toNonNegativeIntValue(item.totalCount ?? item.total_count, items.length),
    items,
  }
}

export async function fetchAdminFailedBackgroundJobs(
  query: FailedBackgroundJobsQuery,
): Promise<FailedBackgroundJobsPage> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  })
  const data = await apiClient.get(
    `${BACKGROUND_JOBS_BASE_PATH}/failed?${params.toString()}`,
  )
  return mapFailedBackgroundJobsPage(data, query)
}

export async function fetchAdminBackgroundJobsHistory(
  query: FailedBackgroundJobsQuery,
): Promise<BackgroundJobRetryHistoryPage> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  })
  const data = await apiClient.get(
    `${BACKGROUND_JOBS_BASE_PATH}/history?${params.toString()}`,
  )
  return mapBackgroundJobRetryHistoryPage(data, query)
}

/** Reintenta una tarea fallida. El contrato no envía body. */
export async function retryAdminBackgroundJob(
  jobId: string,
): Promise<RetryBackgroundJobResult> {
  const normalizedJobId = jobId.trim()
  const data = await apiClient.request(
    `${BACKGROUND_JOBS_BASE_PATH}/${encodeURIComponent(normalizedJobId)}/retry`,
    { method: "POST" },
  )
  return mapRetryBackgroundJobResult(data, normalizedJobId)
}

function readErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return null
  }
  const status = (error as { status?: unknown }).status
  return typeof status === "number" ? status : null
}

export function classifyAdminBackgroundJobsError(
  error: unknown,
): BackgroundJobsErrorKind {
  const status = readErrorStatus(error)
  if (status == null) return "generic"
  return ERROR_KIND_BY_STATUS[status] ?? "generic"
}
