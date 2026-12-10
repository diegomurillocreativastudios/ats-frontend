import { normalizeAssessmentKind } from "@/lib/pruebas/assessment-kind"
import type { AssessmentKind } from "@/lib/pruebas/types"
import { apiClient } from "@/lib/api"
import { retryOnConflict } from "@/lib/candidato/retry-conflict"
import { takeDeviceHeaders } from "@/lib/candidato/take-device"
import type { CandidateQuestionOption } from "@/lib/candidato/candidate-assessments"
import {
  normalizeConsentSettings,
  type AssessmentConsent,
  type AssessmentConsentSettings,
} from "@/lib/candidato/consent"
import { normalizeWebcamSettings, startBody, type WebcamConsent, type WebcamTakeSettings } from "@/lib/candidato/webcam"

/**
 * T2785: toma anónima de una prueba por el token del enlace del correo.
 * Backend: `AssessmentsTakeController` (`/api/assessments/take/{token}`), sin sesión.
 * Las respuestas se guardan pregunta por pregunta con `answerJson`:
 * - opción única, verdadero/falso y Likert: `{ "optionId": "<guid>" }` (T2851: Likert usa su propio tipo `likert`)
 * - opción múltiple: `{ "optionIds": ["<guid>", ...] }`
 * - texto abierto y corto: `{ "text": "..." }`
 */

/** Subconjunto de `CandidateSafeQuestion` que usa la toma por token. */
export type PublicTakeQuestion = { sectionKey?: string; sectionTitle?: string } & (
  | {
      id: string
      kind: "single_choice" | "multiple_choice"
      prompt: string
      options: CandidateQuestionOption[]
    }
  | {
      id: string
      kind: "likert"
      prompt: string
      scaleMin: number
      scaleMax: number
      /** T2851 CA-1: el valor de cada punto es el id de la opción (se escribe `{ optionId }`). */
      options: Array<{ id: string; label: string; value: string }>
    }
  | { id: string; kind: "open" | "short_text"; prompt: string }
)

export type PublicTakeQuestionKind = PublicTakeQuestion["kind"]

export type PublicTakeAssignmentStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "expired"
  | "cancelled"

export interface PublicTake {
  assignmentId: string
  title: string
  instructions: string | null
  durationMinutes: number | null
  expiresAtUtc: string | null
  assignmentStatus: PublicTakeAssignmentStatus
  sessionStatus: "in_progress" | "submitted" | null
  deadlineAtUtc: string | null
  /** Hora del servidor al responder; base de la cuenta regresiva. */
  serverNowUtc: string | null
  /** Segundos que quedan según el servidor (solo con intento abierto y límite de tiempo). */
  remainingSeconds: number | null
  canAnswer: boolean
  /** T2799 fase 2: solo las técnicas capturan la actividad por pregunta. */
  assessmentKind?: AssessmentKind | null
  /** T2799: RRHH permitió retomar un intento cortado por tiempo. */
  canResume: boolean
  /** T2799: el intento actual es una reanudación. */
  isResumed: boolean
  questions: PublicTakeQuestion[]
  /** Respuestas guardadas, en el formato de valor del formulario. */
  answers: Record<string, unknown>
  /** T2799: preguntas respondidas antes de la interrupción (solo lectura). */
  lockedIds: string[]
  /** Webcam: `null` = sin cámara (flujo de siempre). */
  webcam: WebcamTakeSettings | null
  /** T2800: consentimiento general; `null` = el backend no lo manda (no se pide). */
  consent: AssessmentConsentSettings | null
}

export interface PublicTakeSession {
  sessionId: string
  deadlineAtUtc: string | null
  status: string
  serverNowUtc?: string | null
  remainingSeconds?: number | null
}

/**
 * Fin del intento en el reloj de este dispositivo (T2849 CA-10). El reloj del dispositivo puede
 * estar desfasado, así que se parte del tiempo que queda según el servidor.
 */
export function localDeadlineMs(
  deadlineAtUtc: string | null,
  serverNowUtc: string | null | undefined,
  remainingSeconds: number | null | undefined,
): number | null {
  if (remainingSeconds != null) return Date.now() + remainingSeconds * 1000
  if (!deadlineAtUtc) return null
  const deadline = Date.parse(deadlineAtUtc)
  const serverNow = serverNowUtc ? Date.parse(serverNowUtc) : NaN
  return Number.isNaN(serverNow) ? deadline : Date.now() + (deadline - serverNow)
}

export type PublicTakeErrorCode =
  | "link_invalid"
  | "assessment_expired"
  | "assessment_completed"
  | "assessment_cancelled"
  | "application_closed"
  | "vacancy_closed"
  | "assessment_unavailable"
  | "candidate_inactive"
  | "time_up"
  | "no_attempts_left"
  | "retry_requires_authorization"
  | "not_writable"
  | "answer_invalid"
  | "rate_limited"
  | "unanswered_required"
  | "answer_locked"
  | "webcam_consent_required"
  | "webcam_snapshot_required"
  | "unknown"

const KNOWN_CODES = new Set<string>([
  "webcam_consent_required",
  "webcam_snapshot_required",
  "link_invalid",
  "assessment_expired",
  "assessment_completed",
  "assessment_cancelled",
  "application_closed",
  "vacancy_closed",
  "assessment_unavailable",
  "candidate_inactive",
  "time_up",
  "no_attempts_left",
  "retry_requires_authorization",
  "not_writable",
  "answer_invalid",
  "unanswered_required",
  "answer_locked",
])

/** Nombres del enum del backend (PascalCase); se comparan sin distinguir mayúsculas. */
const KIND_BY_TYPE: Record<string, PublicTakeQuestionKind> = {
  SingleChoice: "single_choice",
  TrueFalse: "single_choice",
  Likert: "likert",
  MultipleChoice: "multiple_choice",
  OpenText: "open",
  ShortText: "short_text",
}

const STATUS_MAP: Record<string, PublicTakeAssignmentStatus> = {
  Pending: "pending",
  InProgress: "in_progress",
  Completed: "completed",
  Expired: "expired",
  Cancelled: "cancelled",
}

function lookup<T>(map: Record<string, T>, key: string | null): T | undefined {
  if (!key) return undefined
  const wanted = key.toLowerCase()
  const hit = Object.keys(map).find((k) => k.toLowerCase() === wanted)
  return hit ? map[hit] : undefined
}

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
}

function str(r: Record<string, unknown>, key: string): string | null {
  const v = r[key]
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null
}

function num(r: Record<string, unknown>, key: string): number | null {
  const v = r[key]
  return typeof v === "number" && Number.isFinite(v) ? v : null
}

function sortOrder(r: Record<string, unknown>): number {
  return num(r, "sortOrder") ?? 0
}

function normalizeQuestion(raw: unknown): PublicTakeQuestion | null {
  const r = rec(raw)
  if (!r) return null
  const id = str(r, "versionQuestionId")
  const kind = lookup(KIND_BY_TYPE, str(r, "type"))
  if (!id || !kind) return null
  const prompt = str(r, "prompt") ?? ""
  const section = { sectionKey: str(r, "sectionKey") ?? undefined, sectionTitle: str(r, "sectionTitle") ?? undefined }
  if (kind === "open" || kind === "short_text") return { id, kind, prompt, ...section }
  const options = (Array.isArray(r.options) ? r.options : [])
    .map(rec)
    .filter((o): o is Record<string, unknown> => o !== null && str(o, "optionId") !== null)
    .sort((a, b) => sortOrder(a) - sortOrder(b))
    .map((o) => ({ id: str(o, "optionId")!, label: str(o, "label") ?? str(o, "value") ?? "" }))
  if (kind === "likert") {
    return {
      id,
      kind,
      prompt,
      scaleMin: 1,
      scaleMax: Math.max(1, options.length),
      options: options.map((o) => ({ ...o, value: o.id })),
      ...section,
    }
  }
  return { id, kind, prompt, options, ...section }
}

function answerValueFromJson(kind: PublicTakeQuestionKind, json: string): unknown {
  try {
    const parsed = rec(JSON.parse(json))
    if (!parsed) return undefined
    if (kind === "single_choice" || kind === "likert") return str(parsed, "optionId") ?? undefined
    if (kind === "multiple_choice") {
      return Array.isArray(parsed.optionIds)
        ? parsed.optionIds.filter((x): x is string => typeof x === "string")
        : undefined
    }
    return typeof parsed.text === "string" ? parsed.text : undefined
  } catch {
    return undefined
  }
}

export function normalizePublicTake(raw: unknown): PublicTake | null {
  const r = rec(raw)
  if (!r) return null
  const assignmentId = str(r, "assignmentId")
  if (!assignmentId) return null

  const rawQuestions = (Array.isArray(r.questions) ? r.questions : [])
    .map(rec)
    .filter((q): q is Record<string, unknown> => q !== null)
    .sort((a, b) => sortOrder(a) - sortOrder(b))
  const questions = rawQuestions
    .map(normalizeQuestion)
    .filter((q): q is PublicTakeQuestion => q !== null)
  const kindById = new Map(questions.map((q) => [q.id, q.kind]))

  const answers: Record<string, unknown> = {}
  const lockedIds: string[] = []
  for (const item of Array.isArray(r.answers) ? r.answers : []) {
    const a = rec(item)
    const qid = a ? str(a, "versionQuestionId") : null
    const kind = qid ? kindById.get(qid) : undefined
    const json = a ? str(a, "answerJson") : null
    if (!qid || !kind || !json) continue
    const value = answerValueFromJson(kind, json)
    if (value !== undefined) answers[qid] = value
    if (a?.isLocked === true) lockedIds.push(qid)
  }

  const sessionStatus = lookup(
    { InProgress: "in_progress", Submitted: "submitted" } as const,
    str(r, "sessionStatus"),
  )
  return {
    assignmentId,
    title: str(r, "title") ?? "",
    instructions: str(r, "instructions"),
    durationMinutes: num(r, "durationMinutes"),
    expiresAtUtc: str(r, "expiresAtUtc"),
    assignmentStatus: lookup(STATUS_MAP, str(r, "assignmentStatus")) ?? "pending",
    sessionStatus: sessionStatus ?? null,
    deadlineAtUtc: str(r, "deadlineAtUtc"),
    serverNowUtc: str(r, "serverNowUtc"),
    remainingSeconds: num(r, "remainingSeconds"),
    canAnswer: r.canAnswer === true,
    assessmentKind: normalizeAssessmentKind(r.assessmentKind),
    canResume: r.canResume === true,
    isResumed: r.isResumed === true,
    questions,
    answers,
    lockedIds,
    webcam: normalizeWebcamSettings(r.webcam),
    consent: normalizeConsentSettings(r.consent),
  }
}

/** Valor del formulario → `answerJson` que valida el backend. */
export function toAnswerJson(kind: PublicTakeQuestionKind, value: unknown): string {
  if (kind === "single_choice" || kind === "likert") return JSON.stringify({ optionId: value })
  if (kind === "multiple_choice") return JSON.stringify({ optionIds: value })
  return JSON.stringify({ text: typeof value === "string" ? value.trim() : "" })
}

const takePath = (token: string, suffix = "") =>
  `/api/assessments/take/${encodeURIComponent(token)}${suffix}`

export async function getPublicTake(token: string): Promise<PublicTake> {
  const take = normalizePublicTake(await apiClient.get(takePath(token)))
  if (!take) throw new Error("invalid_take_payload")
  return take
}

export async function startPublicTake(
  token: string,
  consent: WebcamConsent | null = null,
  generalConsent: AssessmentConsent | null = null,
): Promise<PublicTakeSession> {
  // T2799: el id de dispositivo viaja solo por el BFF (nunca en una llamada directa).
  const r =
    rec(
      await apiClient.request(takePath(token, "/start"), {
        method: "POST",
        body: startBody(consent, generalConsent),
        headers: takeDeviceHeaders(),
      }),
    ) ?? {}
  return {
    sessionId: str(r, "sessionId") ?? "",
    deadlineAtUtc: str(r, "deadlineAtUtc"),
    status: str(r, "status") ?? "",
    serverNowUtc: str(r, "serverNowUtc"),
    remainingSeconds: num(r, "remainingSeconds"),
  }
}

export async function savePublicTakeAnswer(
  token: string,
  questionId: string,
  kind: PublicTakeQuestionKind,
  value: unknown,
): Promise<void> {
  await apiClient.put(
    takePath(token, `/answers/${encodeURIComponent(questionId)}`),
    { answerJson: toAnswerJson(kind, value) },
  )
}

/**
 * T2850 CA-4: avisa que el candidato abrió el enlace. El backend responde 204 siempre (no
 * revela estado); quien llama lo trata como best-effort.
 */
export async function markPublicTakeOpened(token: string): Promise<void> {
  await apiClient.post(takePath(token, "/opened"), {})
}

export async function submitPublicTake(token: string): Promise<void> {
  await retryOnConflict(() => apiClient.post(takePath(token, "/submit"), {}))
}

/** `code` del error del backend (nunca el `message`). */
export function getPublicTakeErrorCode(error: unknown): PublicTakeErrorCode {
  const e = rec(error)
  const status = typeof e?.status === "number" ? e.status : undefined
  const body = rec(e?.body)
  const code = body ? str(body, "code") : null
  if (code && KNOWN_CODES.has(code)) return code as PublicTakeErrorCode
  if (status === 429) return "rate_limited"
  if (status === 404) return "link_invalid"
  if (status === 410) return "assessment_expired"
  return "unknown"
}
