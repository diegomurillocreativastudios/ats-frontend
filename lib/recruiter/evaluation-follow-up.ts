/**
 * Kanban evaluation-stage follow-up: card controls + test fixtures.
 * Production load uses fetchAssessmentFollowUp from the API client.
 */

import type { AssessmentAssignmentRow } from "@/lib/api/recruiter-assessments-assignments"

export type EvaluationFollowUpOutcome =
  | "not_assigned"
  | "not_started"
  | "in_progress"
  | "expired"
  | "cancelled"
  | "completed"

export type EvaluationFollowUpVerdict =
  | "correct"
  | "incorrect"
  | "unanswered"
  | "not_applicable"

export interface EvaluationFollowUpQuestion {
  id: string
  order: number
  prompt: string
  kind: string
  selectedAnswer: string | null
  correctAnswer: string | null
  verdict: EvaluationFollowUpVerdict
  pointsAwarded: number | null
  points: number | null
}

export interface EvaluationFollowUpAssignment {
  id: string
  status: string
  testTitle: string
  versionNumber: number
  assignedAt: string | null
  expiresAt: string | null
  submittedAt: string | null
}

export interface EvaluationFollowUpDetail {
  applicationId: string
  outcome: EvaluationFollowUpOutcome
  assignment: EvaluationFollowUpAssignment | null
  score: number | null
  maxScore: number | null
  questions: EvaluationFollowUpQuestion[]
}

export interface EvaluationKanbanCardControls {
  showStatusSelect: boolean
  showFollowUp: boolean
}

/**
 * Resolves status select + follow-up button for Kanban cards.
 * Outside the evaluation stage, follow-up stays available only after the
 * assessment is completed. Combine `showStatusSelect` with the interview-stage
 * rule via AND in the card.
 */
export function resolveEvaluationKanbanCardControls(params: {
  isEvaluationStage: boolean
  assessmentCompleted: boolean
  assignmentsReady?: boolean
}): EvaluationKanbanCardControls {
  if (params.isEvaluationStage !== true) {
    return {
      showStatusSelect: true,
      showFollowUp: params.assessmentCompleted === true,
    }
  }

  if (params.assignmentsReady !== true) {
    return {
      showStatusSelect: true,
      showFollowUp: true,
    }
  }

  if (params.assessmentCompleted === true) {
    return {
      showStatusSelect: true,
      showFollowUp: true,
    }
  }

  return {
    showStatusSelect: false,
    showFollowUp: true,
  }
}

/**
 * Builds applicationId → completed for the vacancy board.
 * If any row for an application is completed, the map entry is true.
 */
export function buildAssessmentCompletedByApplication(
  rows: readonly Pick<AssessmentAssignmentRow, "applicationId" | "completed">[],
): Map<string, boolean> {
  const map = new Map<string, boolean>()
  for (const row of rows) {
    const applicationId = String(row.applicationId ?? "").trim()
    if (applicationId === "") continue
    if (row.completed === true) {
      map.set(applicationId, true)
      continue
    }
    if (!map.has(applicationId)) {
      map.set(applicationId, false)
    }
  }
  return map
}

function previewNotStarted(
  applicationId: string,
  outcome: Exclude<EvaluationFollowUpOutcome, "completed">,
): EvaluationFollowUpDetail {
  const statusByOutcome: Record<
    Exclude<EvaluationFollowUpOutcome, "completed">,
    string
  > = {
    not_assigned: "NotAssigned",
    not_started: "Pending",
    in_progress: "InProgress",
    expired: "Expired",
    cancelled: "Cancelled",
  }

  if (outcome === "not_assigned") {
    return {
      applicationId,
      outcome,
      assignment: null,
      score: null,
      maxScore: null,
      questions: [],
    }
  }

  return {
    applicationId,
    outcome,
    assignment: {
      id: `preview-assignment-${applicationId || "unknown"}`,
      status: statusByOutcome[outcome],
      testTitle: "Evaluación técnica (preview)",
      versionNumber: 1,
      assignedAt: "2026-11-01T15:00:00.000Z",
      expiresAt: "2026-11-15T15:00:00.000Z",
      submittedAt: null,
    },
    score: null,
    maxScore: null,
    questions: [],
  }
}

function previewCompleted(applicationId: string): EvaluationFollowUpDetail {
  return {
    applicationId,
    outcome: "completed",
    assignment: {
      id: `preview-assignment-${applicationId || "unknown"}`,
      status: "Completed",
      testTitle: "Evaluación técnica (preview)",
      versionNumber: 2,
      assignedAt: "2026-11-01T15:00:00.000Z",
      expiresAt: "2026-11-15T15:00:00.000Z",
      submittedAt: "2026-11-04T18:20:00.000Z",
    },
    score: 51,
    maxScore: 100,
    questions: [
      {
        id: "q-correct",
        order: 1,
        prompt: "¿Cuál es la complejidad de una búsqueda binaria?",
        kind: "single_choice",
        selectedAnswer: "O(log n)",
        correctAnswer: "O(log n)",
        verdict: "correct",
        pointsAwarded: 10,
        points: 10,
      },
      {
        id: "q-incorrect",
        order: 2,
        prompt: "¿Qué estructura usa un stack?",
        kind: "single_choice",
        selectedAnswer: "FIFO",
        correctAnswer: "LIFO",
        verdict: "incorrect",
        pointsAwarded: 0,
        points: 10,
      },
      {
        id: "q-open",
        order: 3,
        prompt: "Describe un riesgo de concurrencia en tu último proyecto.",
        kind: "open",
        selectedAnswer:
          "Race condition al actualizar el inventario sin bloqueo.",
        correctAnswer: null,
        verdict: "not_applicable",
        pointsAwarded: null,
        points: null,
      },
    ],
  }
}

/**
 * Synchronous fixture payload for unit tests only.
 */
export function getEvaluationFollowUpPreview(
  applicationId: string,
  outcome: EvaluationFollowUpOutcome = "not_started",
): EvaluationFollowUpDetail {
  const id = String(applicationId ?? "").trim()
  if (outcome === "completed") {
    return previewCompleted(id)
  }
  return previewNotStarted(id, outcome)
}
