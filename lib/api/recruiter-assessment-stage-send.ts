import { apiClient } from "@/lib/api"
import {
  normalizeInvitationDelivery,
  type InvitationDelivery,
  type InvitationLanguage,
} from "@/lib/pruebas/invitation-delivery"

/**
 * T2785: envío de evaluaciones al mover una postulación a la "etapa de pruebas".
 * Las respuestas se normalizan de forma tolerante (camelCase/PascalCase).
 */

export type AssessmentOptionState =
  | "not_sent"
  | "pending"
  | "in_progress"
  | "expired"
  | "timed_out"
  | "completed"

export type AssessmentOptionAction =
  | "send"
  | "resend"
  | "resend_with_expiry"
  | "none"

/** T2848: acciones extra que el backend permite en la fila (aparte de enviar). */
export type AssessmentOptionAvailableAction =
  | "cancel"
  | "retry"
  | "authorize_retry"
  | "copy_link"
  | "view_result"

/** Etapa (id + nombre) a la que resuelve el envío automático de una prueba. */
export interface AutoAssignStageRef {
  id: string
  name: string
}

export interface AssessmentOption {
  linkId: string
  assignmentId: string | null
  testTitle: string
  /** `Technical` / `Psychometric` tal como lo manda el backend ("" si no viene). */
  testType: string
  /** Motivo de máquina cuando `action` es `none`. */
  reason: string | null
  state: AssessmentOptionState
  action: AssessmentOptionAction
  autoAssigned: boolean
  /** Si la prueba se envía sola al entrar a una etapa (config del link). */
  autoAssign: boolean
  /** Etapa elegida explícitamente; `null` = default (anterior a la entrevista). */
  autoAssignStageId: string | null
  /** Etapa efectiva resuelta por el backend; `null` si el default no resuelve. */
  effectiveAutoAssignStage: AutoAssignStageRef | null
  expiresAtUtc: string | null
  /** T2799: el último intento se cerró por tiempo (sigue en true con una reanudación pendiente). */
  lastAttemptTimedOut: boolean
  /** T2799: RRHH puede conceder la reanudación ahora. */
  canResume: boolean
  /** T2799: motivo cuando `lastAttemptTimedOut` y no `canResume` (p. ej. "resume_pending"). */
  resumeReason: string | null
  /** T2848: intentos usados de la asignación más reciente (null si no hay asignación o backend viejo). */
  attemptsUsed: number | null
  /** T2848: intentos permitidos (`MaxAttemptsOverride ?? MaxAttempts`). */
  allowedAttempts: number | null
  /** T2848: fecha de cancelación de la última asignación. */
  cancelledAtUtc: string | null
  /** T2848: vacío si el backend no lo manda (la UI no deduce acciones). */
  availableActions: AssessmentOptionAvailableAction[]
  /** T2850: entrega de la invitación; `null` si nunca se envió o el backend no lo manda. */
  invitation?: InvitationDelivery | null
}

export interface AssessmentPrompt {
  applicationId: string
  candidateName: string
  options: AssessmentOption[]
  /** `true` si la etapa destino dispara el envío de al menos una prueba. */
  inEvaluationStage?: boolean
}

export interface SendAssessmentResult {
  action: string
  assignmentId: string | null
  status: string | null
  expiresAtUtc: string | null
  accessToken: string | null
  takeUrl: string | null
}

const STATES = new Set<string>([
  "not_sent",
  "pending",
  "in_progress",
  "expired",
  "timed_out",
  "completed",
])
const ACTIONS = new Set<string>(["send", "resend", "resend_with_expiry", "none"])
const AVAILABLE_ACTIONS = new Set<string>([
  "cancel",
  "retry",
  "authorize_retry",
  "copy_link",
  "view_result",
])

const SEND_ERROR_CODES = new Set<string>([
  "expires_at_required",
  "invalid_expires_at",
  "already_completed",
  "timed_out",
  "stage_not_evaluation",
  "link_inactive",
  "test_not_published",
  "vacancy_closed",
  "application_closed",
  "duplicate_assignment",
  "action_not_allowed",
  "not_found",
  "link_missing",
  "forbidden",
  "stage_invalid",
  "assignment_batch_rejected",
  "invalid_language",
])

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
}

function str(r: Record<string, unknown>, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = r[k]
    if (typeof v === "string" && v.trim() !== "") return v.trim()
  }
  return null
}

function int(r: Record<string, unknown>, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = r[k]
    if (typeof v === "number" && Number.isFinite(v)) return v
  }
  return null
}

function availableActions(r: Record<string, unknown>): AssessmentOptionAvailableAction[] {
  const list = r.availableActions ?? r.AvailableActions
  if (!Array.isArray(list)) return []
  return list.filter(
    (a): a is AssessmentOptionAvailableAction =>
      typeof a === "string" && AVAILABLE_ACTIONS.has(a),
  )
}

/** Normaliza `{id,name}` de una etapa; `null` si falta el id. */
export function normalizeAutoAssignStageRef(raw: unknown): AutoAssignStageRef | null {
  const r = rec(raw)
  if (!r) return null
  const id = str(r, "id", "Id", "stageId", "StageId")
  if (!id) return null
  return { id, name: str(r, "name", "Name", "stageName", "StageName") ?? "" }
}

/** Campos de envío automático, comunes a todos los listados de pruebas de la vacante. */
export function normalizeAutoAssignFields(r: Record<string, unknown>): {
  autoAssign: boolean
  autoAssignStageId: string | null
  effectiveAutoAssignStage: AutoAssignStageRef | null
} {
  return {
    autoAssign: (r.autoAssign ?? r.AutoAssign) === true,
    autoAssignStageId: str(r, "autoAssignStageId", "AutoAssignStageId"),
    effectiveAutoAssignStage: normalizeAutoAssignStageRef(
      r.effectiveAutoAssignStage ??
        r.EffectiveAutoAssignStage ??
        r.effectiveStage ??
        r.EffectiveStage,
    ),
  }
}

export function normalizeAssessmentOption(raw: unknown): AssessmentOption | null {
  const r = rec(raw)
  if (!r) return null
  const linkId = str(r, "linkId", "LinkId", "id")
  const state = str(r, "state", "State")
  const action = str(r, "action", "Action")
  if (!linkId || !state || !action || !STATES.has(state) || !ACTIONS.has(action)) {
    return null
  }
  return {
    linkId,
    assignmentId: str(r, "assignmentId", "AssignmentId"),
    testTitle: str(r, "testTitle", "TestTitle", "title") ?? "",
    testType: str(r, "testType", "TestType") ?? "",
    reason: str(r, "reason", "Reason"),
    state: state as AssessmentOptionState,
    action: action as AssessmentOptionAction,
    autoAssigned: (r.autoAssigned ?? r.AutoAssigned) === true,
    ...normalizeAutoAssignFields(r),
    expiresAtUtc: str(r, "expiresAtUtc", "ExpiresAtUtc"),
    lastAttemptTimedOut: (r.lastAttemptTimedOut ?? r.LastAttemptTimedOut) === true,
    canResume: (r.canResume ?? r.CanResume) === true,
    resumeReason: str(r, "resumeReason", "ResumeReason"),
    attemptsUsed: int(r, "attemptsUsed", "AttemptsUsed"),
    allowedAttempts: int(r, "allowedAttempts", "AllowedAttempts"),
    cancelledAtUtc: str(r, "cancelledAtUtc", "CancelledAtUtc"),
    availableActions: availableActions(r),
    invitation: normalizeInvitationDelivery(r.invitation ?? r.Invitation),
  }
}

/** Devuelve `null` si no hay prompt o no trae opciones. */
export function normalizeAssessmentPrompt(
  raw: unknown,
  fallbackApplicationId = "",
): AssessmentPrompt | null {
  const r = rec(raw)
  if (!r) return null
  const list = r.options ?? r.Options
  if (!Array.isArray(list)) return null
  const options = list
    .map(normalizeAssessmentOption)
    .filter((o): o is AssessmentOption => o !== null)
  if (options.length === 0) return null
  const inEvaluationStage = r.inEvaluationStage ?? r.InEvaluationStage
  return {
    applicationId: str(r, "applicationId", "ApplicationId") ?? fallbackApplicationId,
    candidateName: str(r, "candidateName", "CandidateName") ?? "",
    options,
    ...(typeof inEvaluationStage === "boolean" ? { inEvaluationStage } : {}),
  }
}

const base = (applicationId: string) =>
  `/api/recruiter/applications/${encodeURIComponent(applicationId)}/assessments`

/** Vuelve a pedir las opciones para refrescar las filas del diálogo. */
export async function fetchAssessmentOptions(
  applicationId: string,
): Promise<AssessmentPrompt | null> {
  const raw = await apiClient.get(
    `/api/recruiter/applications/${encodeURIComponent(applicationId)}/assessment-options`,
  )
  return normalizeAssessmentPrompt(raw, applicationId)
}

export async function sendStageAssessment(
  applicationId: string,
  linkId: string,
  expiresAtUtc?: string,
  /** T2850 CA-2: idioma del correo; sin él el backend usa su idioma por defecto. */
  language?: InvitationLanguage,
): Promise<SendAssessmentResult> {
  const raw = await apiClient.post(
    `${base(applicationId)}/${encodeURIComponent(linkId)}/send`,
    {
      ...(expiresAtUtc ? { expiresAtUtc } : {}),
      ...(language ? { language } : {}),
    },
  )
  const r = rec(raw) ?? {}
  return {
    action: str(r, "action", "Action") ?? "",
    assignmentId: str(r, "assignmentId", "AssignmentId"),
    status: str(r, "status", "Status"),
    expiresAtUtc: str(r, "expiresAtUtc", "ExpiresAtUtc"),
    accessToken: str(r, "accessToken", "AccessToken"),
    takeUrl: resolveTakeUrl(r),
  }
}

/** Si el backend no tiene `PublicTakeBaseUrl`, arma la URL con el origen actual. */
function resolveTakeUrl(r: Record<string, unknown>): string | null {
  const url = str(r, "takeUrl", "TakeUrl")
  if (url) return url
  const token = str(r, "accessToken", "AccessToken")
  if (!token || typeof window === "undefined") return null
  return `${window.location.origin}/assessments/take/${encodeURIComponent(token)}`
}

export interface AccessLinkResult {
  assignmentId: string | null
  takeUrl: string | null
}

/** Regenera el enlace (el anterior deja de funcionar). Solo `pending`/`in_progress`. */
export async function regenerateAssignmentAccessLink(
  assignmentId: string,
): Promise<AccessLinkResult> {
  const raw = await apiClient.post(
    `/api/recruiter/assessments/assignments/${encodeURIComponent(assignmentId)}/access-link`,
    {},
  )
  const r = rec(raw) ?? {}
  return { assignmentId: str(r, "assignmentId", "AssignmentId"), takeUrl: resolveTakeUrl(r) }
}

export interface AutoAssignResult {
  linkId: string
  autoAssign: boolean
  autoAssignStageId: string | null
  effectiveStage: AutoAssignStageRef | null
}

export interface AutoAssignInput {
  autoAssign: boolean
  /**
   * `undefined` = no se manda (el backend conserva la etapa);
   * `null` = volver al default; string = etapa elegida.
   */
  stageId?: string | null
}

/** PATCH único del envío automático por prueba (checkbox y/o etapa). */
export async function setVacancyAssessmentAutoAssign(
  vacancyId: string,
  linkId: string,
  input: AutoAssignInput,
): Promise<AutoAssignResult> {
  const body: Record<string, unknown> = { autoAssign: input.autoAssign }
  if (input.stageId !== undefined) body.stageId = input.stageId
  const raw = await apiClient.patch(
    `/api/recruiter/vacancies/${encodeURIComponent(vacancyId)}/assessments/${encodeURIComponent(linkId)}/auto-assign`,
    body,
  )
  const r = rec(raw) ?? {}
  return {
    linkId: str(r, "linkId", "LinkId") ?? linkId,
    autoAssign: (r.autoAssign ?? r.AutoAssign) === true,
    autoAssignStageId: str(r, "autoAssignStageId", "AutoAssignStageId"),
    effectiveStage: normalizeAutoAssignStageRef(r.effectiveStage ?? r.EffectiveStage),
  }
}

export interface EligibleCandidate {
  applicationId: string
  fullName: string
  email: string
  stageName: string
  isEligible: boolean
  reason: string | null
}

export interface EligibleCandidates {
  linkId: string
  testTitle: string
  candidates: EligibleCandidate[]
  eligibleCount: number
  skippedCount: number
}

export async function fetchEligibleCandidates(linkId: string): Promise<EligibleCandidates> {
  const raw = await apiClient.get(
    `/api/recruiter/assessments/links/${encodeURIComponent(linkId)}/eligible-candidates`,
  )
  const r = rec(raw) ?? {}
  const list = Array.isArray(r.candidates) ? r.candidates : []
  const candidates = list.flatMap((c): EligibleCandidate[] => {
    const cr = rec(c)
    const applicationId = cr ? str(cr, "applicationId") : null
    if (!cr || !applicationId) return []
    return [{
      applicationId,
      fullName: str(cr, "fullName") ?? "",
      email: str(cr, "email") ?? "",
      stageName: str(cr, "stageName") ?? "",
      isEligible: cr.isEligible === true,
      reason: str(cr, "reason"),
    }]
  })
  return {
    linkId: str(r, "linkId") ?? linkId,
    testTitle: str(r, "testTitle") ?? "",
    candidates,
    eligibleCount: typeof r.eligibleCount === "number" ? r.eligibleCount : candidates.filter((c) => c.isEligible).length,
    skippedCount: typeof r.skippedCount === "number" ? r.skippedCount : candidates.filter((c) => !c.isEligible).length,
  }
}

export interface AssignStageResult {
  sentCount: number
  skipped: { applicationId: string; reason: string }[]
}

export async function assignAssessmentToStage(
  vacancyId: string,
  linkId: string,
  expiresAtUtc?: string,
): Promise<AssignStageResult> {
  const raw = await apiClient.post(
    `/api/recruiter/vacancies/${encodeURIComponent(vacancyId)}/assessments/${encodeURIComponent(linkId)}/assign-stage`,
    expiresAtUtc ? { expiresAtUtc } : {},
  )
  const r = rec(raw) ?? {}
  const sent = Array.isArray(r.sent) ? r.sent : []
  const skipped = (Array.isArray(r.skipped) ? r.skipped : []).flatMap((x) => {
    const xr = rec(x)
    const applicationId = xr ? str(xr, "applicationId") : null
    return xr && applicationId ? [{ applicationId, reason: str(xr, "reason") ?? "" }] : []
  })
  return { sentCount: sent.length, skipped }
}

/** `code` del error del backend si es uno conocido; nunca se usa el `message`. */
export function getSendErrorCode(error: unknown): string | null {
  const body = rec(rec(error)?.body)
  const raw = body ? str(body, "code", "Code") : null
  if (!raw) return null
  const snake = raw.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase()
  return SEND_ERROR_CODES.has(snake) ? snake : null
}
