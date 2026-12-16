import type { AssessmentKind, QuestionKind } from "@/lib/pruebas/types"
import type { AssessmentConsentSettings } from "@/lib/candidato/consent"
import type { WebcamTakeSettings } from "@/lib/candidato/webcam"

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

/** Option whose chosen value is written back as-is (Likert scale value / option id, True-False boolean). */
export interface CandidateValueOption<T> {
  id: string
  label: string
  value: T
}

/** Section of a question (T2851 CA-4). Absent on demo questions. */
interface CandidateQuestionSection {
  sectionKey?: string
  sectionTitle?: string
}

/**
 * Question payload safe for the candidate UI — never includes keys or scores.
 */
export type CandidateSafeQuestion = CandidateQuestionSection &
  (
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
      /** Stored labels and the boolean written back (T2851 CA-3). Absent on older payloads. */
      options?: CandidateValueOption<boolean>[]
    }
  | {
      id: string
      kind: "likert"
      prompt: string
      scaleMin: number
      scaleMax: number
      /** One point per option, in order (T2851 CA-1/CA-2). Absent on older payloads. */
      options?: CandidateValueOption<number | string>[]
    }
  | {
      id: string
      kind: "numeric" | "open" | "short_text"
      prompt: string
    }
  )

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
  /** T2799 fase 2: solo las técnicas llevan la línea de tiempo de integridad. */
  assessmentKind?: AssessmentKind | null
}

export interface CandidateAssessmentAssignmentDetail
  extends CandidateAssessmentAssignmentSummary {
  instructions: string
  durationMinutes: number
  description: string
  /** T2799: RRHH permitió retomar un intento cortado por tiempo. */
  canResume?: boolean
}

export interface CandidateAssessmentSessionAnswer {
  questionId: string
  value: unknown
  /** T2799: respondida antes de la interrupción; solo lectura. */
  isLocked?: boolean
}

export interface CandidateAssessmentSession {
  id: string
  assignmentId: string
  attemptNumber: number
  startedAt: string
  deadlineAt: string
  status: CandidateSessionStatus
  /** T2799: el intento es una reanudación. */
  isResumed?: boolean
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
  /** Webcam: `null` = sin cámara (flujo de siempre). */
  webcam: WebcamTakeSettings | null
  /** T2800: consentimiento general; `null` = el backend no lo manda (no se pide). */
  consent: AssessmentConsentSettings | null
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

/** T2799: ids de preguntas bloqueadas (respondidas antes de la interrupción). */
export function lockedQuestionIds(
  session: CandidateAssessmentSession | null | undefined,
): Set<string> {
  return new Set(
    (session?.answers ?? []).filter((a) => a.isLocked === true).map((a) => a.questionId),
  )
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
      // Portal: scale value (number). Link: option id (string), T2851 CA-1.
      return (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && value.length > 0)
    case "numeric":
      return typeof value === "number" && Number.isFinite(value)
    case "open":
    case "short_text":
      return typeof value === "string" && value.trim().length > 0
    default:
      return false
  }
}
