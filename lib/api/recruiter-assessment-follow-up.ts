import { apiClient } from "@/lib/api"
import type {
  EvaluationFollowUpAssignment,
  EvaluationFollowUpDetail,
  EvaluationFollowUpOutcome,
  EvaluationFollowUpQuestion,
  EvaluationFollowUpVerdict,
} from "@/lib/recruiter/evaluation-follow-up"

const FOLLOW_UP_PATH = "/api/recruiter/applications"

const OUTCOMES = new Set<EvaluationFollowUpOutcome>([
  "not_assigned",
  "not_started",
  "in_progress",
  "expired",
  "cancelled",
  "completed",
])

const VERDICTS = new Set<EvaluationFollowUpVerdict>([
  "correct",
  "incorrect",
  "unanswered",
  "not_applicable",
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
): number | null {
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

function normalizeOutcome(raw: string | null): EvaluationFollowUpOutcome | null {
  if (!raw) return null
  const snake = toSnakeCode(raw)
  if (OUTCOMES.has(snake as EvaluationFollowUpOutcome)) {
    return snake as EvaluationFollowUpOutcome
  }
  return null
}

function normalizeVerdict(raw: string | null): EvaluationFollowUpVerdict {
  if (!raw) return "not_applicable"
  const snake = toSnakeCode(raw)
  if (VERDICTS.has(snake as EvaluationFollowUpVerdict)) {
    return snake as EvaluationFollowUpVerdict
  }
  return "not_applicable"
}

function normalizeAssignment(
  raw: unknown,
): EvaluationFollowUpAssignment | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "Id", "assignmentId", "AssignmentId"])
  const testTitle = pickString(record, ["testTitle", "TestTitle"])
  if (!id || !testTitle) return null
  return {
    id,
    status: pickString(record, ["status", "Status"]) ?? "",
    testTitle,
    versionNumber: pickNumber(record, ["versionNumber", "VersionNumber"]) ?? 0,
    assignedAt: pickString(record, [
      "assignedAt",
      "AssignedAt",
      "assignedAtUtc",
      "AssignedAtUtc",
    ]),
    expiresAt: pickString(record, [
      "expiresAt",
      "ExpiresAt",
      "expiresAtUtc",
      "ExpiresAtUtc",
    ]),
    submittedAt: pickString(record, [
      "submittedAt",
      "SubmittedAt",
      "submittedAtUtc",
      "SubmittedAtUtc",
    ]),
  }
}

function normalizeQuestion(raw: unknown): EvaluationFollowUpQuestion | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "Id", "questionId", "QuestionId"])
  const prompt = pickString(record, ["prompt", "Prompt", "label", "Label"])
  if (!id || !prompt) return null
  return {
    id,
    order: pickNumber(record, ["order", "Order", "sortOrder", "SortOrder"]) ?? 0,
    prompt,
    kind: pickString(record, ["kind", "Kind", "type", "Type"]) ?? "",
    selectedAnswer: pickString(record, [
      "selectedAnswer",
      "SelectedAnswer",
      "answerDisplay",
      "AnswerDisplay",
    ]),
    correctAnswer: pickString(record, [
      "correctAnswer",
      "CorrectAnswer",
      "expectedAnswer",
      "ExpectedAnswer",
    ]),
    verdict: normalizeVerdict(
      pickString(record, ["verdict", "Verdict", "result", "Result"]),
    ),
    pointsAwarded: pickNumber(record, [
      "pointsAwarded",
      "PointsAwarded",
      "awardedPoints",
      "AwardedPoints",
    ]),
    points: pickNumber(record, ["points", "Points", "maxPoints", "MaxPoints"]),
  }
}

/**
 * Maps the assessment-follow-up payload to the modal detail shape.
 */
export function normalizeAssessmentFollowUpDetail(
  raw: unknown,
  fallbackApplicationId = "",
): EvaluationFollowUpDetail | null {
  const root = asRecord(raw)
  if (!root) return null
  const applicationId =
    pickString(root, ["applicationId", "ApplicationId"]) ??
    String(fallbackApplicationId ?? "").trim()
  const outcome = normalizeOutcome(
    pickString(root, ["outcome", "Outcome", "status", "Status"]),
  )
  if (!applicationId || !outcome) return null

  const assignment = normalizeAssignment(
    root.assignment ?? root.Assignment ?? null,
  )
  const questionsRaw = Array.isArray(root.questions)
    ? root.questions
    : Array.isArray(root.Questions)
      ? root.Questions
      : []
  const questions =
    outcome === "completed"
      ? questionsRaw
          .map(normalizeQuestion)
          .filter((item): item is EvaluationFollowUpQuestion => item != null)
          .sort((a, b) => a.order - b.order)
      : []

  return {
    applicationId,
    outcome,
    assignment: outcome === "not_assigned" ? null : assignment,
    score:
      outcome === "completed"
        ? pickNumber(root, ["score", "Score", "totalScore", "TotalScore"])
        : null,
    maxScore:
      outcome === "completed"
        ? pickNumber(root, ["maxScore", "MaxScore", "totalMaxScore", "TotalMaxScore"])
        : null,
    questions,
  }
}

export async function fetchAssessmentFollowUp(
  applicationId: string,
): Promise<EvaluationFollowUpDetail> {
  const id = String(applicationId ?? "").trim()
  if (id === "") {
    throw new Error("applicationId requerido")
  }
  const raw = await apiClient.get(
    `${FOLLOW_UP_PATH}/${encodeURIComponent(id)}/assessment-follow-up`,
  )
  const normalized = normalizeAssessmentFollowUpDetail(raw, id)
  if (!normalized) {
    throw new Error("Respuesta de seguimiento de evaluación inválida")
  }
  return normalized
}
