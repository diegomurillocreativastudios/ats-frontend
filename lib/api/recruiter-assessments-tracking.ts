import {
  normalizeInvitationDelivery,
  type InvitationDelivery,
} from "@/lib/pruebas/invitation-delivery"
import { apiClient, type ApiClientError } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  QUERY_FETCH_ALL_PAGE_SIZE,
  fetchAllHeaderPagedList,
} from "@/lib/api/query-paging"
import {
  normalizeIntegrityLevel,
  normalizeResumeGrant,
  normalizeResumeOptions,
  type IntegrityLevel,
  type ResumeGrant,
  type ResumeOptions,
} from "@/lib/pruebas/integrity"
import type {
  AssignmentStatus,
  TrackingEventKind,
  TrackingQualificationLabel,
} from "@/lib/pruebas/types"

const ASSIGNMENTS_PATH = "/api/recruiter/assessments/assignments"
const TRACKING_PATH = `${ASSIGNMENTS_PATH}/tracking`

export type AssessmentTrackingStatus = AssignmentStatus

export type AssessmentTrackingGradingStatus = TrackingQualificationLabel

export interface AssessmentTrackingEvent {
  type: TrackingEventKind
  at: string
  actorUserId: string | null
}

export interface AssessmentTrackingAssignment {
  id: string
  applicationId: string
  vacancyId: string
  vacancyTitle: string
  candidateProfileId: string
  candidateName: string
  candidateEmail: string
  testVersionId: string
  testTitle: string
  versionNumber: number
  status: AssessmentTrackingStatus
  assignedAt: string
  expiresAt: string | null
  allowedAttempts: number
  attemptsUsed: number
  gradingStatus: AssessmentTrackingGradingStatus | null
  applicationClosed: boolean
  /** T2799: el último intento se cortó por tiempo (habilita "Permitir retomar"). */
  lastAttemptTimedOut: boolean
  /** T2799: `null` si el candidato aún no ha enviado ningún intento. */
  integrityLevel: IntegrityLevel | null
  events: AssessmentTrackingEvent[]
  /** T2850: entrega de la invitación; `null`/ausente si nunca se envió o backend viejo. */
  invitation?: InvitationDelivery | null
}

export interface ListAssessmentTrackingFilters {
  vacancyId?: string
  status?: AssessmentTrackingStatus
}

const TRACKING_ERROR_CODES = new Set([
  "not_found",
  "action_not_allowed",
  "application_closed",
  "invalid_expires_at",
  "forbidden",
  "resume_not_allowed",
])

const STATUS_FROM_API: Record<string, AssessmentTrackingStatus> = {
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

const GRADING_FROM_API: Record<string, AssessmentTrackingGradingStatus> = {
  answers_submitted: "answers_submitted",
  AnswersSubmitted: "answers_submitted",
  pending_review: "pending_review",
  PendingReview: "pending_review",
  reviewed: "reviewed",
  Reviewed: "reviewed",
}

const EVENT_KIND_FROM_API: Record<string, TrackingEventKind> = {
  created: "created",
  cancelled: "cancelled",
  expired: "expired",
  reminded: "reminded",
  extended: "extended",
  retried: "retried",
  started: "started",
  submitted: "submitted",
  attempt_authorized: "attempt_authorized",
  answer_reviewed: "answer_reviewed",
  scored: "scored",
  reviewed: "reviewed",
  timed_out: "timed_out",
  resume_granted: "resume_granted",
  resumed: "resumed",
  auto_submitted: "auto_submitted",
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

function normalizeErrorCode(raw: string): string {
  const trimmed = raw.trim()
  if (TRACKING_ERROR_CODES.has(trimmed)) return trimmed
  const snake = toSnakeCode(trimmed)
  return TRACKING_ERROR_CODES.has(snake) ? snake : snake || trimmed
}

function normalizeAssignmentStatus(
  raw: string | null,
): AssessmentTrackingStatus | null {
  if (!raw) return null
  return STATUS_FROM_API[raw] ?? STATUS_FROM_API[toSnakeCode(raw)] ?? null
}

function normalizeGradingStatus(
  raw: string | null,
): AssessmentTrackingGradingStatus | null {
  if (!raw) return null
  return GRADING_FROM_API[raw] ?? GRADING_FROM_API[toSnakeCode(raw)] ?? null
}

function normalizeEventKind(raw: string | null): TrackingEventKind {
  if (!raw) return "unknown"
  return (
    EVENT_KIND_FROM_API[raw] ??
    EVENT_KIND_FROM_API[toSnakeCode(raw)] ??
    "unknown"
  )
}

export function normalizeAssessmentTrackingEvent(
  raw: unknown,
): AssessmentTrackingEvent | null {
  const record = asRecord(raw)
  if (!record) return null
  const at = pickString(record, ["at", "At", "atUtc", "AtUtc"])
  if (!at) return null
  return {
    type: normalizeEventKind(pickString(record, ["type", "Type", "kind", "Kind"])),
    at,
    actorUserId: pickString(record, [
      "actorUserId",
      "ActorUserId",
      "actorId",
      "ActorId",
    ]),
  }
}

export function normalizeAssessmentTrackingAssignment(
  raw: unknown,
): AssessmentTrackingAssignment | null {
  const record = asRecord(raw)
  if (!record) return null

  const id = pickString(record, ["id", "Id"])
  const applicationId = pickString(record, ["applicationId", "ApplicationId"])
  const vacancyId = pickString(record, ["vacancyId", "VacancyId"])
  const vacancyTitle =
    pickString(record, ["vacancyTitle", "VacancyTitle"]) ?? ""
  const candidateProfileId = pickString(record, [
    "candidateProfileId",
    "CandidateProfileId",
  ])
  const candidateName =
    pickString(record, [
      "candidateName",
      "CandidateName",
      "fullName",
      "FullName",
    ]) ?? ""
  const testVersionId = pickString(record, ["testVersionId", "TestVersionId"])
  const testTitle = pickString(record, ["testTitle", "TestTitle"]) ?? ""
  const status = normalizeAssignmentStatus(
    pickString(record, ["status", "Status"]),
  )
  const assignedAt = pickString(record, [
    "assignedAt",
    "AssignedAt",
    "assignedAtUtc",
    "AssignedAtUtc",
  ])

  if (
    !id ||
    !applicationId ||
    !vacancyId ||
    !candidateProfileId ||
    !testVersionId ||
    !status ||
    !assignedAt
  ) {
    return null
  }

  const eventsRaw = Array.isArray(record.events)
    ? record.events
    : Array.isArray(record.Events)
      ? record.Events
      : []

  const events = eventsRaw
    .map(normalizeAssessmentTrackingEvent)
    .filter((event): event is AssessmentTrackingEvent => event != null)

  const gradingStatus = normalizeGradingStatus(
    pickString(record, ["gradingStatus", "GradingStatus"]),
  )

  return {
    id,
    applicationId,
    vacancyId,
    vacancyTitle,
    candidateProfileId,
    candidateName,
    candidateEmail:
      pickString(record, ["candidateEmail", "CandidateEmail", "email", "Email"]) ??
      "",
    testVersionId,
    testTitle,
    versionNumber: pickNumber(record, ["versionNumber", "VersionNumber"], 0),
    status,
    assignedAt,
    expiresAt: pickString(record, [
      "expiresAt",
      "ExpiresAt",
      "expiresAtUtc",
      "ExpiresAtUtc",
    ]),
    allowedAttempts: pickNumber(
      record,
      ["allowedAttempts", "AllowedAttempts"],
      1,
    ),
    attemptsUsed: pickNumber(record, ["attemptsUsed", "AttemptsUsed"], 0),
    gradingStatus: status === "completed" ? gradingStatus : null,
    applicationClosed:
      pickBoolean(record, [
        "applicationClosed",
        "ApplicationClosed",
        "isApplicationClosed",
        "IsApplicationClosed",
      ]) ?? false,
    lastAttemptTimedOut:
      pickBoolean(record, ["lastAttemptTimedOut", "LastAttemptTimedOut"]) ?? false,
    integrityLevel: normalizeIntegrityLevel(record.integrityLevel ?? record.IntegrityLevel),
    events,
    invitation: normalizeInvitationDelivery(record.invitation ?? record.Invitation),
  }
}

export function getAssessmentTrackingApiErrorCode(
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

export function resolveAssessmentTrackingErrorMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const code = getAssessmentTrackingApiErrorCode(error)
  if (code && TRACKING_ERROR_CODES.has(code)) {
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

function buildTrackingListPath(
  filters: ListAssessmentTrackingFilters = {},
): string {
  const params = new URLSearchParams()
  if (filters.vacancyId) params.set("vacancyId", filters.vacancyId)
  if (filters.status) params.set("status", filters.status)
  const qs = params.toString()
  return qs ? `${TRACKING_PATH}?${qs}` : TRACKING_PATH
}

export async function listAllAssessmentTrackingAssignments(
  filters: ListAssessmentTrackingFilters = {},
): Promise<AssessmentTrackingAssignment[]> {
  const path = buildTrackingListPath(filters)
  const rawItems = await fetchAllHeaderPagedList(
    path,
    QUERY_FETCH_ALL_PAGE_SIZE,
  )
  return rawItems
    .map(normalizeAssessmentTrackingAssignment)
    .filter(
      (item): item is AssessmentTrackingAssignment => item != null,
    )
}

async function postTrackingAction(
  assignmentId: string,
  action: "remind" | "cancel" | "extend" | "retry",
  body?: Record<string, unknown>,
): Promise<AssessmentTrackingAssignment> {
  const id = String(assignmentId ?? "").trim()
  if (!id) {
    throw new Error("assignmentId required")
  }
  const raw = await apiClient.post(
    `${ASSIGNMENTS_PATH}/${encodeURIComponent(id)}/${action}`,
    body,
  )
  const normalized = normalizeAssessmentTrackingAssignment(raw)
  if (!normalized) {
    throw new Error("Respuesta de seguimiento de evaluación inválida")
  }
  return normalized
}

export async function remindAssessmentAssignment(
  assignmentId: string,
): Promise<AssessmentTrackingAssignment> {
  return postTrackingAction(assignmentId, "remind")
}

export async function cancelAssessmentAssignment(
  assignmentId: string,
): Promise<AssessmentTrackingAssignment> {
  return postTrackingAction(assignmentId, "cancel")
}

export async function extendAssessmentAssignment(
  assignmentId: string,
  expiresAt: string,
): Promise<AssessmentTrackingAssignment> {
  return postTrackingAction(assignmentId, "extend", { expiresAt })
}

export async function retryAssessmentAssignment(
  assignmentId: string,
): Promise<AssessmentTrackingAssignment> {
  return postTrackingAction(assignmentId, "retry")
}

/** T2799: condiciones para permitir que el candidato retome un intento cortado por tiempo. */
export async function getAssessmentResumeOptions(
  assignmentId: string,
): Promise<ResumeOptions> {
  const raw = await apiClient.get(
    `${ASSIGNMENTS_PATH}/${encodeURIComponent(assignmentId)}/resume-options`,
  )
  const options = normalizeResumeOptions(raw)
  if (!options) throw new Error("Respuesta de opciones de reanudación inválida")
  return options
}

/**
 * T2799: concede la reanudación. El enlace anterior deja de funcionar.
 * Un 409 `resume_not_allowed` (p. ej. otra persona ya la concedió) se resuelve volviendo a
 * pedir `resume-options` y mostrando el texto según su `reason`.
 */
export async function grantAssessmentResume(
  assignmentId: string,
  input: { minutes: number; sendEmail: boolean },
): Promise<ResumeGrant> {
  const raw = await apiClient.post(
    `${ASSIGNMENTS_PATH}/${encodeURIComponent(assignmentId)}/resume`,
    input,
  )
  const grant = normalizeResumeGrant(raw)
  if (!grant) throw new Error("Respuesta de reanudación inválida")
  return grant
}
