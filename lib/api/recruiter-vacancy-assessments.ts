import { apiClient, type ApiClientError } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  normalizeAssessmentTestDetail,
  questionRowsForDraft,
  type AssessmentQuestionView,
  type AssessmentTestDetailView,
} from "@/lib/api/recruiter-assessments-tests"
import { PORTAL_ASSESSMENT_KIND } from "@/lib/pruebas/assessment-kind"

/**
 * Atajo atómico desde una vacante: crea la prueba, la publica y la vincula a la
 * vacante en una sola llamada. No reemplaza el flujo de Vinculaciones del
 * Portal Pruebas; se suma a él.
 */
const VACANCIES_PATH = "/api/recruiter/vacancies"

/** El endpoint solo acepta pruebas técnicas. */
export const VACANCY_ASSESSMENT_KIND = PORTAL_ASSESSMENT_KIND

export type VacancyAssessmentErrorCode =
  | "vacancy_closed"
  | "questions_required"
  | "questions_incompatible"
  | "duplicate_link"
  | "not_found"
  | "forbidden"
  | "validation"

const ERROR_CODES = new Set<string>([
  "vacancy_closed",
  "questions_required",
  "questions_incompatible",
  "duplicate_link",
  "not_found",
  "validation",
])

export interface CreateAndLinkAssessmentInput {
  title: string
  description: string
  instructions: string
  durationMinutes?: number
  maxAttempts?: number
  questions: readonly AssessmentQuestionView[]
  /** Ids de preguntas reutilizadas del catálogo (se envían como `questionId`). */
  linkQuestionIds?: ReadonlySet<string>
}

export interface VacancyAssessmentLink {
  id: string
  vacancyId: string
  /** `link.assessmentTestVersionId`: id que necesita el flujo de asignación. */
  testVersionId: string
  active: boolean
  linkedAt: string | null
}

export interface CreateAndLinkAssessmentResult {
  test: AssessmentTestDetailView
  link: VacancyAssessmentLink
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function pickString(
  record: Record<string, unknown>,
  keys: readonly string[],
): string | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "string" && value.trim() !== "") return value.trim()
  }
  return null
}

function pickBoolean(
  record: Record<string, unknown>,
  keys: readonly string[],
): boolean | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === "boolean") return value
  }
  return null
}

export function createAndLinkPath(vacancyId: string): string {
  return `${VACANCIES_PATH}/${encodeURIComponent(vacancyId)}/assessments/create-and-link`
}

export function normalizeVacancyAssessmentLink(
  raw: unknown,
): VacancyAssessmentLink | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "Id"])
  const testVersionId = pickString(record, [
    "assessmentTestVersionId",
    "AssessmentTestVersionId",
    "testVersionId",
    "TestVersionId",
  ])
  if (!id || !testVersionId) return null
  return {
    id,
    vacancyId: pickString(record, ["vacancyId", "VacancyId"]) ?? "",
    testVersionId,
    active:
      pickBoolean(record, ["isActive", "IsActive", "active", "Active"]) ?? true,
    linkedAt: pickString(record, [
      "linkedAtUtc",
      "LinkedAtUtc",
      "createdAtUtc",
      "CreatedAtUtc",
      "linkedAt",
      "LinkedAt",
    ]),
  }
}

export function normalizeCreateAndLinkResult(
  raw: unknown,
): CreateAndLinkAssessmentResult | null {
  const root = asRecord(raw)
  if (!root) return null
  const test = normalizeAssessmentTestDetail(root.test ?? root.Test ?? root)
  const link = normalizeVacancyAssessmentLink(root.link ?? root.Link)
  if (!test || !link) return null
  return { test, link }
}

export function getVacancyAssessmentErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null
  const status = "status" in error ? (error as ApiClientError).status : undefined
  const record = asRecord(
    "body" in error ? (error as ApiClientError).body : undefined,
  )
  const raw = record ? pickString(record, ["code", "Code"]) : null
  if (raw) {
    const normalized = raw.trim()
    if (ERROR_CODES.has(normalized)) return normalized
    const snake = normalized
      .replace(/([a-z])([A-Z])/g, "$1_$2")
      .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
      .toLowerCase()
    if (ERROR_CODES.has(snake)) return snake
  }
  if (status === 403) return "forbidden"
  if (status === 404) return "not_found"
  if (status === 409) return "duplicate_link"
  return raw ? raw.trim() : null
}

/** Mensajes por campo de un 400 `validation`: `[{ field, message }]`. */
export function getVacancyAssessmentFieldErrors(
  error: unknown,
): { field: string; message: string }[] {
  if (typeof error !== "object" || error === null || !("body" in error)) {
    return []
  }
  const record = asRecord((error as ApiClientError).body)
  const list = record?.errors ?? record?.Errors
  if (!Array.isArray(list)) return []
  return list.flatMap((item) => {
    const row = asRecord(item)
    if (!row) return []
    const message = pickString(row, ["message", "Message"])
    if (!message) return []
    return [{ field: pickString(row, ["field", "Field"]) ?? "", message }]
  })
}

export function resolveVacancyAssessmentErrorMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const code = getVacancyAssessmentErrorCode(error)
  if (code === "validation") {
    const messages = getVacancyAssessmentFieldErrors(error).map(
      (item) => item.message,
    )
    if (messages.length > 0) return messages.join(" ")
  }
  if (code && code !== "validation" && ERROR_CODES.has(code)) {
    return t(`errors.${code}`)
  }
  if (code === "forbidden") return t("errors.forbidden")
  const fieldMessages = getVacancyAssessmentFieldErrors(error).map(
    (item) => item.message,
  )
  if (fieldMessages.length > 0) return fieldMessages.join(" ")
  return getApiErrorMessage(error)
}

export async function createAndLinkVacancyAssessment(
  vacancyId: string,
  input: CreateAndLinkAssessmentInput,
): Promise<CreateAndLinkAssessmentResult> {
  const trimmedVacancyId = vacancyId.trim()
  if (!trimmedVacancyId) {
    const err = new Error("not_found") as ApiClientError
    err.status = 404
    err.body = { message: "not_found", code: "not_found" }
    throw err
  }

  // Mismo payload que POST /assessments/tests, sin `ownerCompanyId` (legacy,
  // lo ignora el backend) y sin vacante en el body (va en la ruta).
  const body: Record<string, unknown> = {
    title: input.title,
    description: input.description,
    type: "Technical",
    instructions: input.instructions,
    questions: questionRowsForDraft(input.questions, input.linkQuestionIds),
  }
  if (input.durationMinutes !== undefined) {
    body.durationMinutes = input.durationMinutes
  }
  if (input.maxAttempts !== undefined) {
    body.maxAttempts = input.maxAttempts
  }

  const raw = await apiClient.post(createAndLinkPath(trimmedVacancyId), body)
  const result = normalizeCreateAndLinkResult(raw)
  if (!result) {
    throw new Error("Respuesta de creación y vinculación inválida")
  }
  return result
}

/** Vincula una versión ya publicada a la vacante (`POST vacancies/{id}/assessments`). */
export async function linkPublishedVersionToVacancy(
  vacancyId: string,
  assessmentTestVersionId: string,
): Promise<VacancyAssessmentLink | null> {
  const raw = await apiClient.post(
    `${VACANCIES_PATH}/${encodeURIComponent(vacancyId.trim())}/assessments`,
    { assessmentTestVersionId },
  )
  return normalizeVacancyAssessmentLink(raw)
}
