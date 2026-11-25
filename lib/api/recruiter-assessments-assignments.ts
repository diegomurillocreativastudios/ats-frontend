import { apiClient, type ApiClientError } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  QUERY_FETCH_ALL_PAGE_SIZE,
  fetchAllHeaderPagedList,
  fetchHeaderPagedList,
  type HeaderPagedResult,
} from "@/lib/api/query-paging"

const ASSIGNMENTS_PATH = "/api/recruiter/assessments/assignments"
const LINKS_PATH = "/api/recruiter/assessments/links"

export type AssessmentEligibilityReason =
  | "vacancy_mismatch"
  | "application_inactive"
  | "application_final"
  | "vacancy_closed"
  | "link_inactive"
  | "test_not_published"
  | "duplicate_assignment"

export type AssessmentAssignmentStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "expired"
  | "cancelled"

export interface AssessmentEligibleCandidate {
  applicationId: string
  candidateProfileId: string
  fullName: string
  email: string
  stageId: string
  stageName: string
  isEligible: boolean
  reason: AssessmentEligibilityReason | null
}

export interface AssessmentEligibleCandidatesResponse {
  linkId: string
  vacancyId: string
  vacancyTitle: string
  testVersionId: string
  testTitle: string
  versionNumber: number
  candidates: AssessmentEligibleCandidate[]
}

export interface CreateAssessmentAssignmentsInput {
  linkId: string
  applicationIds: string[]
  expiresAtUtc: string
  allowedAttempts: number
}

export interface AssessmentAssignmentRow {
  id: string
  applicationId: string
  testVersionId: string
  status: AssessmentAssignmentStatus
  assignedAt: string
  expiresAt: string
  allowedAttempts: number
  testTitle: string | null
  versionNumber: number | null
  /** True only when status is Completed (or API sends completed=true). */
  completed: boolean
}

export interface CreateAssessmentAssignmentsResult {
  assignments: AssessmentAssignmentRow[]
}

export interface AssessmentAssignmentFailure {
  applicationId: string
  reason: AssessmentEligibilityReason | "unknown"
}

export interface ListAssessmentAssignmentsFilters {
  vacancyId?: string
  testVersionId?: string
  status?: AssessmentAssignmentStatus
  page?: number
  pageSize?: number
}

const ELIGIBILITY_REASONS = new Set<AssessmentEligibilityReason>([
  "vacancy_mismatch",
  "application_inactive",
  "application_final",
  "vacancy_closed",
  "link_inactive",
  "test_not_published",
  "duplicate_assignment",
])

const ASSIGNMENT_ERROR_CODES = new Set([
  "link_missing",
  "not_found",
  "assignment_batch_rejected",
  "vacancy_closed",
  "version_not_published",
  "test_not_published",
  "selection_required",
  "expires_invalid",
  "attempts_invalid",
])

const STATUS_FROM_API: Record<string, AssessmentAssignmentStatus> = {
  pending: "pending",
  Pending: "pending",
  in_progress: "in_progress",
  InProgress: "in_progress",
  completed: "completed",
  Completed: "completed",
  expired: "expired",
  Expired: "expired",
  cancelled: "cancelled",
  Cancelled: "cancelled",
}

const STATUS_TO_API: Record<AssessmentAssignmentStatus, string> = {
  pending: "Pending",
  in_progress: "InProgress",
  completed: "Completed",
  expired: "Expired",
  cancelled: "Cancelled",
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

function pickNumber(
  raw: Record<string, unknown>,
  keys: string[],
  fallback = 0,
): number {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === "number" && Number.isFinite(value)) {
      return value
    }
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return fallback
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

function toSnakeCode(raw: string): string {
  return raw
    .trim()
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
    .replace(/-/g, "_")
    .toLowerCase()
}

function normalizeEligibilityReason(
  raw: string | null,
): AssessmentEligibilityReason | null {
  if (!raw) return null
  const snake = toSnakeCode(raw)
  if (ELIGIBILITY_REASONS.has(snake as AssessmentEligibilityReason)) {
    return snake as AssessmentEligibilityReason
  }
  return null
}

function normalizeErrorCode(raw: string): string {
  const trimmed = raw.trim()
  if (ASSIGNMENT_ERROR_CODES.has(trimmed)) return trimmed
  const snake = toSnakeCode(trimmed)
  return ASSIGNMENT_ERROR_CODES.has(snake) ? snake : snake || trimmed
}

function normalizeAssignmentStatus(
  raw: string | null,
): AssessmentAssignmentStatus | null {
  if (!raw) return null
  return STATUS_FROM_API[raw] ?? STATUS_FROM_API[toSnakeCode(raw)] ?? null
}

export function normalizeAssessmentEligibleCandidate(
  raw: unknown,
): AssessmentEligibleCandidate | null {
  const record = asRecord(raw)
  if (!record) return null
  const applicationId = pickString(record, [
    "applicationId",
    "ApplicationId",
  ])
  const candidateProfileId = pickString(record, [
    "candidateProfileId",
    "CandidateProfileId",
  ])
  const fullName = pickString(record, [
    "fullName",
    "FullName",
    "candidateName",
    "CandidateName",
    "name",
    "Name",
  ])
  if (!applicationId || !candidateProfileId || !fullName) return null
  const reasonRaw = pickString(record, ["reason", "Reason", "ineligibilityReason"])
  const isEligible =
    pickBoolean(record, ["isEligible", "IsEligible", "eligible", "Eligible"]) ??
    false
  return {
    applicationId,
    candidateProfileId,
    fullName,
    email:
      pickString(record, ["email", "Email", "userEmail", "UserEmail"]) ?? "",
    stageId: pickString(record, ["stageId", "StageId"]) ?? "",
    stageName: pickString(record, ["stageName", "StageName"]) ?? "",
    isEligible,
    reason: isEligible ? null : normalizeEligibilityReason(reasonRaw),
  }
}

export function normalizeAssessmentEligibleCandidatesResponse(
  raw: unknown,
): AssessmentEligibleCandidatesResponse | null {
  const root = asRecord(raw)
  if (!root) return null
  const linkId = pickString(root, ["linkId", "LinkId"])
  const vacancyId = pickString(root, ["vacancyId", "VacancyId"])
  const vacancyTitle = pickString(root, ["vacancyTitle", "VacancyTitle"])
  const testVersionId = pickString(root, ["testVersionId", "TestVersionId"])
  const testTitle = pickString(root, ["testTitle", "TestTitle"])
  if (!linkId || !vacancyId || !vacancyTitle || !testVersionId || !testTitle) {
    return null
  }
  const candidatesRaw = Array.isArray(root.candidates)
    ? root.candidates
    : Array.isArray(root.Candidates)
      ? root.Candidates
      : []
  const candidates = candidatesRaw
    .map(normalizeAssessmentEligibleCandidate)
    .filter((item): item is AssessmentEligibleCandidate => item != null)
    .sort((a, b) => {
      if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1
      return a.fullName.localeCompare(b.fullName)
    })
  return {
    linkId,
    vacancyId,
    vacancyTitle,
    testVersionId,
    testTitle,
    versionNumber: pickNumber(root, ["versionNumber", "VersionNumber"], 0),
    candidates,
  }
}

export function normalizeAssessmentAssignmentRow(
  raw: unknown,
): AssessmentAssignmentRow | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "Id"])
  const applicationId = pickString(record, [
    "applicationId",
    "ApplicationId",
  ])
  const testVersionId = pickString(record, [
    "testVersionId",
    "TestVersionId",
  ])
  const status = normalizeAssignmentStatus(
    pickString(record, ["status", "Status"]),
  )
  const assignedAt =
    pickString(record, [
      "assignedAtUtc",
      "AssignedAtUtc",
      "assignedAt",
      "AssignedAt",
    ]) ?? ""
  const expiresAt =
    pickString(record, [
      "expiresAtUtc",
      "ExpiresAtUtc",
      "expiresAt",
      "ExpiresAt",
    ]) ?? ""
  if (!id || !applicationId || !testVersionId || !status || !assignedAt || !expiresAt) {
    return null
  }
  const completedFlag = pickBoolean(record, [
    "completed",
    "Completed",
    "isCompleted",
    "IsCompleted",
  ])
  const completed = completedFlag ?? status === "completed"
  const versionRaw = pickNumber(
    record,
    ["versionNumber", "VersionNumber"],
    Number.NaN,
  )
  return {
    id,
    applicationId,
    testVersionId,
    status,
    assignedAt,
    expiresAt,
    allowedAttempts: pickNumber(
      record,
      [
        "allowedAttempts",
        "AllowedAttempts",
        "maxAttemptsOverride",
        "MaxAttemptsOverride",
      ],
      1,
    ),
    testTitle: pickString(record, ["testTitle", "TestTitle"]),
    versionNumber: Number.isFinite(versionRaw) ? versionRaw : null,
    completed,
  }
}

export function normalizeCreateAssessmentAssignmentsResult(
  raw: unknown,
): CreateAssessmentAssignmentsResult | null {
  const root = asRecord(raw)
  if (!root) return null
  const listRaw = Array.isArray(root.assignments)
    ? root.assignments
    : Array.isArray(root.Assignments)
      ? root.Assignments
      : Array.isArray(raw)
        ? raw
        : null
  if (!listRaw) return null
  const assignments = listRaw
    .map(normalizeAssessmentAssignmentRow)
    .filter((item): item is AssessmentAssignmentRow => item != null)
  return { assignments }
}

export function getAssessmentAssignmentApiErrorCode(
  error: unknown,
): string | null {
  if (typeof error !== "object" || error === null) return null
  const body = "body" in error ? (error as ApiClientError).body : undefined
  const record = asRecord(body)
  if (!record) return null
  const code = pickString(record, ["code", "Code"])
  if (!code) return null
  return normalizeErrorCode(code)
}

export function getAssessmentAssignmentBatchFailures(
  error: unknown,
): AssessmentAssignmentFailure[] {
  if (typeof error !== "object" || error === null) return []
  const body = "body" in error ? (error as ApiClientError).body : undefined
  const record = asRecord(body)
  if (!record) return []
  const failuresRaw = Array.isArray(record.failures)
    ? record.failures
    : Array.isArray(record.Failures)
      ? record.Failures
      : []
  return failuresRaw
    .map((item) => {
      const row = asRecord(item)
      if (!row) return null
      const applicationId = pickString(row, [
        "applicationId",
        "ApplicationId",
      ])
      if (!applicationId) return null
      const reason =
        normalizeEligibilityReason(
          pickString(row, ["reason", "Reason"]),
        ) ?? "unknown"
      return { applicationId, reason }
    })
    .filter((item): item is AssessmentAssignmentFailure => item != null)
}

export function resolveAssessmentAssignmentErrorMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const code = getAssessmentAssignmentApiErrorCode(error)
  if (code && ASSIGNMENT_ERROR_CODES.has(code)) {
    return t(`errors.${code}`)
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as ApiClientError).status === 404
  ) {
    return t("errors.not_found")
  }
  if (typeof error === "object" && error !== null && "body" in error) {
    const body = asRecord((error as ApiClientError).body)
    const bodyMessage = body ? pickString(body, ["message", "Message"]) : null
    if (bodyMessage) return bodyMessage
  }
  const apiMessage = getApiErrorMessage(error)
  if (apiMessage && apiMessage !== "Error desconocido") {
    return apiMessage
  }
  return t("errors.generic")
}

export async function getEligibleCandidates(
  linkId: string,
): Promise<AssessmentEligibleCandidatesResponse> {
  const raw = await apiClient.get(
    `${LINKS_PATH}/${encodeURIComponent(linkId)}/eligible-candidates`,
  )
  const normalized = normalizeAssessmentEligibleCandidatesResponse(raw)
  if (!normalized) {
    throw new Error("Respuesta de candidatos elegibles inválida")
  }
  return normalized
}

export async function createAssessmentAssignments(
  input: CreateAssessmentAssignmentsInput,
): Promise<CreateAssessmentAssignmentsResult> {
  const raw = await apiClient.post(ASSIGNMENTS_PATH, {
    linkId: input.linkId,
    applicationIds: input.applicationIds,
    expiresAtUtc: input.expiresAtUtc,
    allowedAttempts: input.allowedAttempts,
  })
  const normalized = normalizeCreateAssessmentAssignmentsResult(raw)
  if (!normalized) {
    throw new Error("Respuesta de asignaciones inválida")
  }
  return normalized
}

function buildAssessmentAssignmentsListPath(
  filters: ListAssessmentAssignmentsFilters = {},
): string {
  const params = new URLSearchParams()
  if (filters.vacancyId) params.set("vacancyId", filters.vacancyId)
  if (filters.testVersionId) params.set("testVersionId", filters.testVersionId)
  if (filters.status) params.set("status", STATUS_TO_API[filters.status])
  const qs = params.toString()
  return qs ? `${ASSIGNMENTS_PATH}?${qs}` : ASSIGNMENTS_PATH
}

export async function listAssessmentAssignments(
  filters: ListAssessmentAssignmentsFilters = {},
): Promise<HeaderPagedResult<AssessmentAssignmentRow>> {
  const path = buildAssessmentAssignmentsListPath(filters)
  const page = await fetchHeaderPagedList(path, {
    page: filters.page ?? 1,
    pageSize: filters.pageSize ?? 20,
  })
  const items = page.items
    .map(normalizeAssessmentAssignmentRow)
    .filter((item): item is AssessmentAssignmentRow => item != null)
  return { ...page, items }
}

/**
 * All assignment rows for a vacancy (paged until exhausted).
 */
export async function listAllAssessmentAssignmentsForVacancy(
  vacancyId: string,
): Promise<AssessmentAssignmentRow[]> {
  const id = String(vacancyId ?? "").trim()
  if (id === "") return []
  const path = buildAssessmentAssignmentsListPath({ vacancyId: id })
  const rawItems = await fetchAllHeaderPagedList(
    path,
    QUERY_FETCH_ALL_PAGE_SIZE,
  )
  return rawItems
    .map(normalizeAssessmentAssignmentRow)
    .filter((item): item is AssessmentAssignmentRow => item != null)
}
