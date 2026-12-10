import { normalizeAssessmentKind } from "@/lib/pruebas/assessment-kind"
import { apiClient, type ApiClientError } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import { retryOnConflict } from "@/lib/candidato/retry-conflict"
import { takeDeviceHeaders } from "@/lib/candidato/take-device"
import { normalizeConsentSettings, type AssessmentConsent } from "@/lib/candidato/consent"
import { normalizeWebcamSettings, startBody, type WebcamConsent } from "@/lib/candidato/webcam"
import type {
  CandidateAssessmentAssignmentDetail,
  CandidateAssessmentAssignmentSummary,
  CandidateAssessmentSession,
  CandidateAssessmentSessionAnswer,
  CandidateAssessmentTakePayload,
  CandidateAssignmentStatus,
  CandidateQuestionOption,
  CandidateSafeQuestion,
  CandidateSessionStatus,
} from "@/lib/candidato/candidate-assessments"
import type { QuestionKind } from "@/lib/pruebas/types"

const ASSIGNMENTS_PATH = "/api/candidate/assessments/assignments"
const SESSIONS_PATH = "/api/candidate/assessments/sessions"

export type CandidateAssessmentErrorCode =
  | "not_found"
  | "validation"
  | "expired"
  | "cancelled"
  | "completed"
  | "attempts_exhausted"
  | "time_up"
  | "session_closed"
  | "application_closed"
  | "retry_not_authorized"
  | "unanswered_required"
  | "answer_locked"
  | "webcam_consent_required"
  | "webcam_snapshot_required"

const KNOWN_ERROR_CODES = new Set<CandidateAssessmentErrorCode>([
  "not_found",
  "validation",
  "expired",
  "cancelled",
  "completed",
  "attempts_exhausted",
  "time_up",
  "session_closed",
  "application_closed",
  "retry_not_authorized",
  "unanswered_required",
  "answer_locked",
  "webcam_consent_required",
  "webcam_snapshot_required",
])

const STATUS_FROM_API: Record<string, CandidateAssignmentStatus> = {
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

const SESSION_STATUS_FROM_API: Record<string, CandidateSessionStatus> = {
  in_progress: "in_progress",
  InProgress: "in_progress",
  submitted: "submitted",
  Submitted: "submitted",
}

const QUESTION_KINDS = new Set<QuestionKind>([
  "single_choice",
  "multiple_choice",
  "true_false",
  "likert",
  "numeric",
  "open",
  "short_text",
])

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

function toSnakeCode(raw: string): string {
  return raw
    .trim()
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
    .replace(/-/g, "_")
    .toLowerCase()
}

function normalizeAssignmentStatus(
  raw: string | null,
): CandidateAssignmentStatus | null {
  if (!raw) return null
  return STATUS_FROM_API[raw] ?? STATUS_FROM_API[toSnakeCode(raw)] ?? null
}

function normalizeSessionStatus(
  raw: string | null,
): CandidateSessionStatus | null {
  if (!raw) return null
  return (
    SESSION_STATUS_FROM_API[raw] ??
    SESSION_STATUS_FROM_API[toSnakeCode(raw)] ??
    null
  )
}

function normalizeQuestionKind(raw: string | null): QuestionKind | null {
  if (!raw) return null
  const snake = toSnakeCode(raw)
  return QUESTION_KINDS.has(snake as QuestionKind)
    ? (snake as QuestionKind)
    : null
}

export function normalizeCandidateAssessmentAssignmentSummary(
  raw: unknown,
): CandidateAssessmentAssignmentSummary | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "Id"])
  const vacancyId = pickString(record, ["vacancyId", "VacancyId"])
  const vacancyTitle =
    pickString(record, ["vacancyTitle", "VacancyTitle"]) ?? ""
  const testTitle = pickString(record, ["testTitle", "TestTitle"])
  const status = normalizeAssignmentStatus(
    pickString(record, ["status", "Status"]),
  )
  const expiresAt = pickString(record, ["expiresAt", "ExpiresAt"])
  if (!id || !vacancyId || !testTitle || !status || !expiresAt) return null
  return {
    id,
    vacancyId,
    vacancyTitle,
    testTitle,
    versionNumber: pickNumber(record, ["versionNumber", "VersionNumber"], 1),
    status,
    expiresAt,
    allowedAttempts: pickNumber(
      record,
      ["allowedAttempts", "AllowedAttempts"],
      1,
    ),
    attemptsUsed: pickNumber(record, ["attemptsUsed", "AttemptsUsed"], 0),
    assessmentKind: normalizeAssessmentKind(
      pickString(record, ["assessmentKind", "AssessmentKind"]),
    ),
  }
}

export function normalizeCandidateAssessmentAssignmentDetail(
  raw: unknown,
): CandidateAssessmentAssignmentDetail | null {
  const summary = normalizeCandidateAssessmentAssignmentSummary(raw)
  if (!summary) return null
  const record = asRecord(raw)
  if (!record) return null
  return {
    ...summary,
    instructions:
      pickString(record, ["instructions", "Instructions"]) ?? "",
    durationMinutes: pickNumber(
      record,
      ["durationMinutes", "DurationMinutes"],
      0,
    ),
    description: pickString(record, ["description", "Description"]) ?? "",
    canResume: record.canResume === true || record.CanResume === true,
  }
}

function normalizeOptions(raw: unknown): CandidateQuestionOption[] {
  if (!Array.isArray(raw)) return []
  const options: CandidateQuestionOption[] = []
  for (const item of raw) {
    const record = asRecord(item)
    if (!record) continue
    const id = pickString(record, ["id", "Id"])
    const label = pickString(record, ["label", "Label"])
    if (!id || label == null) continue
    options.push({ id, label })
  }
  return options
}

function normalizeValueOptions<T>(
  raw: unknown,
  readValue: (record: Record<string, unknown>) => T | undefined,
): Array<{ id: string; label: string; value: T }> {
  if (!Array.isArray(raw)) return []
  const options: Array<{ id: string; label: string; value: T }> = []
  for (const item of raw) {
    const record = asRecord(item)
    if (!record) continue
    const id = pickString(record, ["id", "Id"])
    const value = readValue(record)
    if (!id || value === undefined) continue
    options.push({ id, label: pickString(record, ["label", "Label"]) ?? "", value })
  }
  return options
}

export function normalizeCandidateSafeQuestion(
  raw: unknown,
): CandidateSafeQuestion | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "Id"])
  const prompt = pickString(record, ["prompt", "Prompt"])
  const kind = normalizeQuestionKind(pickString(record, ["kind", "Kind"]))
  if (!id || prompt == null || !kind) return null
  const sectionKey = pickString(record, ["sectionKey", "SectionKey"]) ?? undefined
  const sectionTitle = pickString(record, ["sectionTitle", "SectionTitle"]) ?? undefined
  const section = { sectionKey, sectionTitle }
  const rawOptions = record.options ?? record.Options

  if (kind === "single_choice" || kind === "multiple_choice") {
    const options = normalizeOptions(rawOptions)
    if (options.length === 0) return null
    return { id, kind, prompt, options, ...section }
  }
  if (kind === "likert") {
    // T2851 CA-2: one option per point with its scale value (written back on save).
    const options = normalizeValueOptions(rawOptions, (r) => {
      const v = r.scaleValue ?? r.ScaleValue
      return typeof v === "number" && Number.isFinite(v) ? v : undefined
    })
    return {
      id,
      kind,
      prompt,
      scaleMin: pickNumber(record, ["scaleMin", "ScaleMin"], 1),
      scaleMax: pickNumber(record, ["scaleMax", "ScaleMax"], 5),
      ...(options.length > 0 ? { options } : {}),
      ...section,
    }
  }
  if (kind === "true_false") {
    // T2851 CA-3: stored labels plus the boolean written back.
    const options = normalizeValueOptions(rawOptions, (r) => {
      const v = r.wireValue ?? r.WireValue
      return typeof v === "boolean" ? v : undefined
    })
    return { id, kind, prompt, ...(options.length > 0 ? { options } : {}), ...section }
  }
  return { id, kind, prompt, ...section }
}

function normalizeSessionAnswer(
  raw: unknown,
): CandidateAssessmentSessionAnswer | null {
  const record = asRecord(raw)
  if (!record) return null
  const questionId = pickString(record, ["questionId", "QuestionId"])
  if (!questionId) return null
  const value =
    "value" in record
      ? record.value
      : "Value" in record
        ? record.Value
        : undefined
  const isLocked = record.isLocked === true || record.IsLocked === true
  return isLocked ? { questionId, value, isLocked } : { questionId, value }
}

export function normalizeCandidateAssessmentSession(
  raw: unknown,
): CandidateAssessmentSession | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "Id"])
  const assignmentId = pickString(record, ["assignmentId", "AssignmentId"])
  const startedAt = pickString(record, ["startedAt", "StartedAt"])
  const deadlineAt = pickString(record, ["deadlineAt", "DeadlineAt"])
  const status = normalizeSessionStatus(
    pickString(record, ["status", "Status"]),
  )
  if (!id || !assignmentId || !startedAt || !deadlineAt || !status) return null
  const answersRaw = Array.isArray(record.answers)
    ? record.answers
    : Array.isArray(record.Answers)
      ? record.Answers
      : []
  const answers = answersRaw
    .map(normalizeSessionAnswer)
    .filter((row): row is CandidateAssessmentSessionAnswer => row != null)
  return {
    id,
    assignmentId,
    attemptNumber: pickNumber(record, ["attemptNumber", "AttemptNumber"], 1),
    startedAt,
    deadlineAt,
    status,
    isResumed: record.isResumed === true || record.IsResumed === true,
    answers,
    serverNowUtc: pickString(record, ["serverNowUtc", "ServerNowUtc"]),
    remainingSeconds: pickOptionalNumber(record, ["remainingSeconds", "RemainingSeconds"]),
  }
}

function pickOptionalNumber(
  raw: Record<string, unknown>,
  keys: string[],
): number | null {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === "number" && Number.isFinite(value)) return value
  }
  return null
}

export function normalizeCandidateAssessmentAssignmentList(
  raw: unknown,
): CandidateAssessmentAssignmentSummary[] {
  const listRaw = Array.isArray(raw)
    ? raw
    : Array.isArray(asRecord(raw)?.items)
      ? (asRecord(raw)!.items as unknown[])
      : Array.isArray(asRecord(raw)?.Items)
        ? (asRecord(raw)!.Items as unknown[])
        : []
  return listRaw
    .map(normalizeCandidateAssessmentAssignmentSummary)
    .filter(
      (item): item is CandidateAssessmentAssignmentSummary => item != null,
    )
}

export function normalizeCandidateAssessmentTakePayload(
  raw: unknown,
): CandidateAssessmentTakePayload | null {
  const record = asRecord(raw)
  if (!record) return null
  const assignment = normalizeCandidateAssessmentAssignmentDetail(
    record.assignment ?? record.Assignment,
  )
  if (!assignment) return null
  const questionsRaw = Array.isArray(record.questions)
    ? record.questions
    : Array.isArray(record.Questions)
      ? record.Questions
      : []
  const questions = questionsRaw
    .map(normalizeCandidateSafeQuestion)
    .filter((item): item is CandidateSafeQuestion => item != null)
  const sessionRaw = record.session ?? record.Session
  const session =
    sessionRaw == null ? null : normalizeCandidateAssessmentSession(sessionRaw)
  return {
    assignment,
    questions,
    session,
    webcam: normalizeWebcamSettings(record.webcam ?? record.Webcam),
    consent: normalizeConsentSettings(record.consent ?? record.Consent),
  }
}

export function getCandidateAssessmentErrorCode(
  error: unknown,
): CandidateAssessmentErrorCode | null {
  if (typeof error !== "object" || error === null) return null
  const apiError = error as ApiClientError
  const body = "body" in apiError ? asRecord(apiError.body) : null
  const rawCode = body ? pickString(body, ["code", "Code"]) : null
  if (rawCode) {
    const snake = toSnakeCode(rawCode)
    if (KNOWN_ERROR_CODES.has(snake as CandidateAssessmentErrorCode)) {
      return snake as CandidateAssessmentErrorCode
    }
  }
  if (apiError.status === 404) return "not_found"
  if (apiError.status === 400) return "validation"
  return null
}

export function resolveCandidateAssessmentErrorMessage(
  error: unknown,
  fallback: string,
): string {
  const body =
    typeof error === "object" &&
    error !== null &&
    "body" in error
      ? asRecord((error as ApiClientError).body)
      : null
  const bodyMessage = body ? pickString(body, ["message", "Message"]) : null
  if (bodyMessage) return bodyMessage
  const apiMessage = getApiErrorMessage(error)
  if (apiMessage && apiMessage !== "Error desconocido") return apiMessage
  return fallback
}

export async function listMyAssessmentAssignments(): Promise<
  CandidateAssessmentAssignmentSummary[]
> {
  const raw = await apiClient.get(ASSIGNMENTS_PATH)
  return normalizeCandidateAssessmentAssignmentList(raw)
}

export async function getMyAssessmentAssignment(
  assignmentId: string,
): Promise<CandidateAssessmentAssignmentDetail> {
  const raw = await apiClient.get(
    `${ASSIGNMENTS_PATH}/${encodeURIComponent(assignmentId)}`,
  )
  const detail = normalizeCandidateAssessmentAssignmentDetail(raw)
  if (!detail) {
    const err = new Error("not_found") as ApiClientError
    err.status = 404
    err.body = { code: "not_found" }
    throw err
  }
  return detail
}

export async function getMyAssessmentTake(
  assignmentId: string,
): Promise<CandidateAssessmentTakePayload> {
  const raw = await apiClient.get(
    `${ASSIGNMENTS_PATH}/${encodeURIComponent(assignmentId)}/take`,
  )
  const payload = normalizeCandidateAssessmentTakePayload(raw)
  if (!payload) {
    const err = new Error("not_found") as ApiClientError
    err.status = 404
    err.body = { code: "not_found" }
    throw err
  }
  return payload
}

export async function startOrResumeMyAssessmentSession(
  assignmentId: string,
  consent: WebcamConsent | null = null,
  generalConsent: AssessmentConsent | null = null,
): Promise<CandidateAssessmentSession> {
  // T2799: el id de dispositivo viaja solo por el BFF (nunca en una llamada directa).
  const raw = await apiClient.request(
    `${ASSIGNMENTS_PATH}/${encodeURIComponent(assignmentId)}/sessions`,
    { method: "POST", body: startBody(consent, generalConsent), headers: takeDeviceHeaders() },
  )
  const session = normalizeCandidateAssessmentSession(raw)
  if (!session) {
    throw new Error("Respuesta de sesión inválida")
  }
  return session
}

export async function saveMyAssessmentSessionAnswers(
  sessionId: string,
  answers: CandidateAssessmentSessionAnswer[],
): Promise<CandidateAssessmentSession> {
  const raw = await apiClient.put(
    `${SESSIONS_PATH}/${encodeURIComponent(sessionId)}/answers`,
    { answers },
  )
  const session = normalizeCandidateAssessmentSession(raw)
  if (!session) {
    throw new Error("Respuesta de sesión inválida")
  }
  return session
}

/**
 * Envía la sesión. Un 200 del API basta: el cuerpo a veces viene vacío o
 * parcial y no hay que fallar el envío por eso.
 */
export async function submitMyAssessmentSession(
  sessionId: string,
): Promise<CandidateAssessmentSession | null> {
  const raw = await retryOnConflict(() =>
    apiClient.post(`${SESSIONS_PATH}/${encodeURIComponent(sessionId)}/submit`, {}),
  )
  const nested = asRecord(raw)
  const unwrapped =
    nested?.session ??
    nested?.Session ??
    nested?.data ??
    nested?.Data ??
    raw
  return normalizeCandidateAssessmentSession(unwrapped)
}
