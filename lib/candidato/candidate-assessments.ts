import type { QuestionKind } from "@/lib/pruebas/types"

export type CandidateAssignmentStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "expired"
  | "cancelled"

export type CandidateSessionStatus = "in_progress" | "submitted"

export interface CandidateQuestionOption {
  id: string
  label: string
}

/**
 * Question payload safe for the candidate UI — never includes keys or scores.
 */
export type CandidateSafeQuestion =
  | {
      id: string
      kind: "single_choice" | "multiple_choice"
      prompt: string
      options: CandidateQuestionOption[]
    }
  | {
      id: string
      kind: "true_false"
      prompt: string
    }
  | {
      id: string
      kind: "likert"
      prompt: string
      scaleMin: number
      scaleMax: number
    }
  | {
      id: string
      kind: "numeric" | "open" | "short_text"
      prompt: string
    }

export interface CandidateAssessmentAssignmentSummary {
  id: string
  vacancyId: string
  vacancyTitle: string
  testTitle: string
  versionNumber: number
  status: CandidateAssignmentStatus
  expiresAt: string
  allowedAttempts: number
  attemptsUsed: number
}

export interface CandidateAssessmentAssignmentDetail
  extends CandidateAssessmentAssignmentSummary {
  instructions: string
  durationMinutes: number
  description: string
}

export interface CandidateAssessmentSessionAnswer {
  questionId: string
  value: unknown
}

export interface CandidateAssessmentSession {
  id: string
  assignmentId: string
  attemptNumber: number
  startedAt: string
  deadlineAt: string
  status: CandidateSessionStatus
  answers: CandidateAssessmentSessionAnswer[]
  /** Server UTC time when the session was returned; base for the countdown. */
  serverNowUtc?: string | null
  /** Seconds left on the server clock for a timed open attempt. */
  remainingSeconds?: number | null
}

export interface CandidateAssessmentTakePayload {
  assignment: CandidateAssessmentAssignmentDetail
  questions: CandidateSafeQuestion[]
  session: CandidateAssessmentSession | null
}

export interface CandidateVacancyGroup {
  vacancyId: string
  vacancyTitle: string
  assignments: CandidateAssessmentAssignmentSummary[]
}

export function groupAssignmentsByVacancy(
  assignments: readonly CandidateAssessmentAssignmentSummary[],
): CandidateVacancyGroup[] {
  const order: string[] = []
  const map = new Map<string, CandidateVacancyGroup>()
  for (const assignment of assignments) {
    let group = map.get(assignment.vacancyId)
    if (!group) {
      group = {
        vacancyId: assignment.vacancyId,
        vacancyTitle: assignment.vacancyTitle,
        assignments: [],
      }
      map.set(assignment.vacancyId, group)
      order.push(assignment.vacancyId)
    }
    group.assignments.push(assignment)
  }
  return order.map((id) => map.get(id)!)
}

export function canStartOrContinue(
  status: CandidateAssignmentStatus,
): boolean {
  return status === "pending" || status === "in_progress"
}

export function answersMapFromSession(
  session: CandidateAssessmentSession | null | undefined,
): Record<string, unknown> {
  if (!session) return {}
  const map: Record<string, unknown> = {}
  for (const answer of session.answers) {
    map[answer.questionId] = answer.value
  }
  return map
}

export function isCandidateSafeAnswerComplete(
  question: Pick<CandidateSafeQuestion, "kind"> | { kind: QuestionKind },
  value: unknown,
): boolean {
  switch (question.kind) {
    case "single_choice":
      return typeof value === "string" && value.length > 0
    case "multiple_choice":
      return Array.isArray(value) && value.length > 0
    case "true_false":
      return typeof value === "boolean"
    case "likert":
      return typeof value === "number" && Number.isFinite(value)
    case "numeric":
      return typeof value === "number" && Number.isFinite(value)
    case "open":
    case "short_text":
      return typeof value === "string" && value.trim().length > 0
    default:
      return false
  }
}
