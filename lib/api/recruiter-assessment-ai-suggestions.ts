import { apiClient, type ApiClientError } from "@/lib/api"
import { getAssessmentApiErrorCode } from "@/lib/api/recruiter-assessments-tests"

const TESTS_PATH = "/api/recruiter/assessments/tests"

/** Text-only suggestion for an IPIP copy. The backend saves nothing. */
export interface AssessmentAiSuggestion {
  description: string
  instructionsIntro: string
  officialInstructions: string
  /** Already joined as `intro + "\n\n" + official`. */
  instructions: string
  model: string | null
  promptVersion: string | null
}

export type AiSuggestionErrorKind =
  | "unavailable"
  | "vacancy_required"
  | "locked"
  | "not_ipip"
  | "not_found"
  | "unknown"

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

/** Text the AI can suggest; omit `fields` to get both. */
export type AiSuggestionField = "description" | "instructionsIntro"

/** How to rework the text on screen: expand, summarize or reword it. */
export type AiSuggestionAdjust = "longer" | "shorter" | "rephrase"

export interface AiSuggestionRequest {
  vacancyId?: string
  fields?: readonly AiSuggestionField[]
  /**
   * Reworks `currentText` instead of starting from scratch. The backend needs
   * exactly one field in `fields` and the text (max 400), or answers 400 validation.
   */
  adjust?: { mode: AiSuggestionAdjust; currentText: string }
}

/**
 * POST tests/{id}/ai-suggestions → 200 with the requested suggestions.
 * `fields` limits generation (and its AI cost) to those texts; the rest come null.
 */
export async function requestAssessmentAiSuggestion(
  testId: string,
  input: AiSuggestionRequest = {},
): Promise<AssessmentAiSuggestion> {
  const vacancyId = input.vacancyId?.trim()
  const body: Record<string, unknown> = {}
  if (vacancyId) body.vacancyId = vacancyId
  if (input.fields && input.fields.length > 0) body.fields = [...input.fields]
  if (input.adjust) {
    body.adjust = input.adjust.mode
    body.currentText = input.adjust.currentText
  }
  const raw = asRecord(
    await apiClient.post(
      `${TESTS_PATH}/${encodeURIComponent(testId)}/ai-suggestions`,
      body,
    ),
  )
  return {
    description: text(raw.description).trim(),
    instructionsIntro: text(raw.instructionsIntro).trim(),
    officialInstructions: text(raw.officialInstructions),
    instructions: text(raw.instructions),
    model: text(raw.model) || null,
    promptVersion: text(raw.promptVersion) || null,
  }
}

/** Decides by `code` (the `message` is English, for logs only). */
export function classifyAiSuggestionError(error: unknown): AiSuggestionErrorKind {
  const code = getAssessmentApiErrorCode(error)
  if (code === "ai_unavailable" || code === "ai_invalid_response") {
    return "unavailable"
  }
  if (code === "ipip_locked") return "locked"
  if (code === "ipip_required") return "not_ipip"
  const failure = error as Partial<ApiClientError> | null
  const status = typeof failure?.status === "number" ? failure.status : null
  if (status === 503) return "unavailable"
  if (status === 404) return "not_found"
  if (status === 400) {
    const errors = asRecord(failure?.body).errors
    const needsVacancy =
      Array.isArray(errors) &&
      errors.some((item) => /^vacancyId$/i.test(text(asRecord(item).field)))
    if (needsVacancy) return "vacancy_required"
  }
  return "unknown"
}
