/**
 * Identity of the unique Kanban interview stage is the `isInterviewStage` flag only.
 * Never match on persisted names such as "Interview" or "Entrevista".
 */

import {
  isHiredTerminalStage,
  isRejectionShortcutStage,
  resolveApplicationStage,
  sortApplicationStageCatalog,
  type ApplicationStageCatalogItem,
  type ApplicationStageRef,
} from "@/lib/recruiter/stage-move-validation"

export interface InterviewStageFlags {
  final?: boolean
  isHiredStage?: boolean
  isInterviewStage?: boolean
  isEvaluationStage?: boolean
}

export type InterviewLeaveGateCode =
  | "ok"
  | "interview_not_done"
  | "interview_feedback_required"

export interface InterviewLeaveGateResult {
  allowed: boolean
  code: InterviewLeaveGateCode
}

/**
 * Reads the interview-stage flag from a catalog payload (camelCase, snake_case, or PascalCase).
 */
export function readIsInterviewStageFromApi(
  item: Record<string, unknown> | null | undefined
): boolean {
  if (item == null) return false
  return Boolean(
    item.isInterviewStage ?? item.is_interview_stage ?? item.IsInterviewStage
  )
}

export function isInterviewPipelineStage(
  stage: Pick<InterviewStageFlags, "isInterviewStage"> | null | undefined
): boolean {
  return stage?.isInterviewStage === true
}

/**
 * Backend rejects combining the interview stage with `final`, `isHiredStage`,
 * or `isEvaluationStage`.
 */
export function canEnableInterviewStage(
  stage:
    | Pick<InterviewStageFlags, "final" | "isHiredStage" | "isEvaluationStage">
    | null
    | undefined
): boolean {
  if (stage == null) return false
  return (
    stage.final !== true &&
    stage.isHiredStage !== true &&
    stage.isEvaluationStage !== true
  )
}

/**
 * Backend rejects combining final or hired with interview or evaluation.
 */
export function canEnableFinalOrHiredStage(
  stage:
    | Pick<InterviewStageFlags, "isInterviewStage" | "isEvaluationStage">
    | null
    | undefined
): boolean {
  return (
    stage?.isInterviewStage !== true && stage?.isEvaluationStage !== true
  )
}

export function canShowInterviewFeedbackAction(params: {
  isInterviewStage: boolean
  interviewDone?: boolean
  applicationId?: string | null
  readOnly?: boolean
}): boolean {
  if (params.readOnly) return false
  if (params.isInterviewStage !== true) return false
  if (params.interviewDone !== true) return false
  return String(params.applicationId ?? "").trim() !== ""
}

/**
 * Reads interviewDone from an applicant / application card payload.
 */
export function readInterviewDoneFromApplicant(
  match:
    | {
        interviewDone?: boolean | null
        interview_done?: boolean | null
        InterviewDone?: boolean | null
      }
    | null
    | undefined
): boolean {
  if (match == null) return false
  if (typeof match.interviewDone === "boolean") return match.interviewDone
  if (typeof match.interview_done === "boolean") return match.interview_done
  if (typeof match.InterviewDone === "boolean") return match.InterviewDone
  return false
}

/**
 * Reads hasInterviewFeedback from an applicant / application card payload.
 */
export function readHasInterviewFeedbackFromApplicant(
  match:
    | {
        hasInterviewFeedback?: boolean | null
        has_interview_feedback?: boolean | null
        HasInterviewFeedback?: boolean | null
      }
    | null
    | undefined
): boolean {
  if (match == null) return false
  if (typeof match.hasInterviewFeedback === "boolean") {
    return match.hasInterviewFeedback
  }
  if (typeof match.has_interview_feedback === "boolean") {
    return match.has_interview_feedback
  }
  if (typeof match.HasInterviewFeedback === "boolean") {
    return match.HasInterviewFeedback
  }
  return false
}

export function readApplicationId(
  match: { applicationId?: string | null; application_id?: string | null } | null | undefined
): string | null {
  const direct = match?.applicationId ?? match?.application_id
  if (direct == null) return null
  const trimmed = String(direct).trim()
  return trimmed === "" ? null : trimmed
}

/**
 * Gates leaving the interview stage forward. Entering interview or rejecting
 * stay unrestricted by interviewDone / feedback. Backward moves are blocked
 * earlier by pipeline geometry (`canMoveApplicationStage`).
 */
export function validateInterviewStageLeaveMove(params: {
  current: ApplicationStageRef
  target: ApplicationStageRef
  catalog: readonly ApplicationStageCatalogItem[]
  interviewDone?: boolean
  hasInterviewFeedback?: boolean
}): InterviewLeaveGateResult {
  const sorted = sortApplicationStageCatalog(params.catalog)
  const from = resolveApplicationStage(params.current, sorted)
  const to = resolveApplicationStage(params.target, sorted)

  if (!from || !to) return { allowed: true, code: "ok" }
  if (from.id === to.id) return { allowed: true, code: "ok" }

  if (isInterviewPipelineStage(to)) {
    return { allowed: true, code: "ok" }
  }

  if (!isInterviewPipelineStage(from)) {
    return { allowed: true, code: "ok" }
  }

  if (isRejectionShortcutStage(to)) {
    return { allowed: true, code: "ok" }
  }

  const fromIndex = sorted.findIndex((stage) => stage.id === from.id)
  const toIndex = sorted.findIndex((stage) => stage.id === to.id)
  if (fromIndex < 0 || toIndex < 0) return { allowed: true, code: "ok" }

  const isForwardNeighbor = toIndex === fromIndex + 1
  const isHiredForward = isHiredTerminalStage(to) && toIndex > fromIndex
  if (!isForwardNeighbor && !isHiredForward) {
    return { allowed: true, code: "ok" }
  }

  if (params.interviewDone !== true) {
    return { allowed: false, code: "interview_not_done" }
  }
  if (params.hasInterviewFeedback !== true) {
    return { allowed: false, code: "interview_feedback_required" }
  }
  return { allowed: true, code: "ok" }
}

/**
 * Optimistic catalog update: enabling interview on one stage clears the flag on the rest.
 */
export function applyInterviewStageToggleLocal<
  T extends { id: string; isInterviewStage?: boolean },
>(stages: readonly T[], stageId: string, newValue: boolean): T[] {
  const targetId = String(stageId)
  return stages.map((stage) => {
    if (String(stage.id) === targetId) {
      return { ...stage, isInterviewStage: newValue }
    }
    if (newValue) return { ...stage, isInterviewStage: false }
    return stage
  })
}

/**
 * Optimistic catalog update: enabling hired on one stage clears the flag on the rest.
 * Disabling only clears the target (zero hired stages is allowed).
 */
export function applyHiredStageToggleLocal<
  T extends { id: string; isHiredStage?: boolean },
>(stages: readonly T[], stageId: string, newValue: boolean): T[] {
  const targetId = String(stageId)
  return stages.map((stage) => {
    if (String(stage.id) === targetId) {
      return { ...stage, isHiredStage: newValue }
    }
    if (newValue) return { ...stage, isHiredStage: false }
    return stage
  })
}

/**
 * Optimistic catalog update: enabling interview-done on one status clears it on the rest.
 */
export function applyInterviewDoneToggleLocal<
  T extends { id: string; isInterviewDone?: boolean },
>(statuses: readonly T[], statusId: string, newValue: boolean): T[] {
  const targetId = String(statusId)
  return statuses.map((status) => {
    if (String(status.id) === targetId) {
      return { ...status, isInterviewDone: newValue }
    }
    if (newValue) return { ...status, isInterviewDone: false }
    return status
  })
}

/** Minimal interview fields needed to pick the active one for a Kanban card. */
export interface InterviewCardRef {
  id: string
  candidateProfileId: string
  status: string
  scheduledAtUtc: string
  createdAtUtc?: string | null
}

export type VacancyInterviewsLoadState =
  | "idle"
  | "loading"
  | "ready"
  | "error"

export interface InterviewKanbanCardControls {
  showScheduleInterview: boolean
  showManageInterview: boolean
  showInterviewFeedback: boolean
  /** When true, use guided interview CTAs instead of the legacy locked select. */
  useGuidedInterviewActions: boolean
  showStatusSelect: boolean
  /**
   * Only for the legacy fallback path: lock the status select until interviewDone.
   * Guided path never locks — it hides the select until feedback exists.
   */
  isStatusSelectLockedByInterview: boolean
  activeInterviewId: string | null
}

function interviewTimeMs(value: string | null | undefined): number {
  if (value == null || String(value).trim() === "") return 0
  const ms = Date.parse(String(value))
  return Number.isFinite(ms) ? ms : 0
}

/**
 * Active interview for a candidate: same profile, not Cancelled, latest
 * scheduledAtUtc (tie-break createdAtUtc).
 */
export function pickActiveInterviewForCandidate(
  interviews: readonly InterviewCardRef[],
  candidateProfileId: string | null | undefined
): InterviewCardRef | null {
  const profileId = String(candidateProfileId ?? "").trim()
  if (profileId === "") return null

  let best: InterviewCardRef | null = null
  let bestScheduled = Number.NEGATIVE_INFINITY
  let bestCreated = Number.NEGATIVE_INFINITY

  for (const interview of interviews) {
    if (String(interview.candidateProfileId ?? "").trim() !== profileId) {
      continue
    }
    if (String(interview.status) === "Cancelled") continue
    const interviewId = String(interview.id ?? "").trim()
    if (interviewId === "") continue

    const scheduled = interviewTimeMs(interview.scheduledAtUtc)
    const created = interviewTimeMs(interview.createdAtUtc)
    if (
      best == null ||
      scheduled > bestScheduled ||
      (scheduled === bestScheduled && created > bestCreated)
    ) {
      best = interview
      bestScheduled = scheduled
      bestCreated = created
    }
  }

  return best
}

/**
 * Builds a map of candidateProfileId → active interview id for the vacancy board.
 */
export function buildActiveInterviewIdByCandidate(
  interviews: readonly InterviewCardRef[]
): Map<string, string> {
  const byCandidate = new Map<string, InterviewCardRef[]>()
  for (const interview of interviews) {
    const profileId = String(interview.candidateProfileId ?? "").trim()
    if (profileId === "") continue
    const list = byCandidate.get(profileId)
    if (list) list.push(interview)
    else byCandidate.set(profileId, [interview])
  }

  const result = new Map<string, string>()
  for (const [profileId, list] of byCandidate) {
    const active = pickActiveInterviewForCandidate(list, profileId)
    if (active) result.set(profileId, String(active.id).trim())
  }
  return result
}

/**
 * Resolves which interview actions and status select the Kanban card should show
 * on the interview stage.
 */
export function resolveInterviewKanbanCardControls(params: {
  isInterviewStage: boolean
  readOnly?: boolean
  interviewsLoadState: VacancyInterviewsLoadState
  candidateProfileId?: string | null
  activeInterviewId?: string | null
  interviewDone?: boolean
  hasInterviewFeedback?: boolean
  applicationId?: string | null
}): InterviewKanbanCardControls {
  const readOnly = params.readOnly === true
  const interviewDone = params.interviewDone === true
  const hasInterviewFeedback = params.hasInterviewFeedback === true
  const activeInterviewId =
    String(params.activeInterviewId ?? "").trim() || null
  const candidateProfileId =
    String(params.candidateProfileId ?? "").trim() || null

  const showInterviewFeedback = canShowInterviewFeedbackAction({
    isInterviewStage: params.isInterviewStage,
    interviewDone,
    applicationId: params.applicationId,
    readOnly,
  })

  if (params.isInterviewStage !== true) {
    return {
      showScheduleInterview: false,
      showManageInterview: false,
      showInterviewFeedback: false,
      useGuidedInterviewActions: false,
      showStatusSelect: true,
      isStatusSelectLockedByInterview: false,
      activeInterviewId: null,
    }
  }

  if (readOnly) {
    return {
      showScheduleInterview: false,
      showManageInterview: false,
      showInterviewFeedback: false,
      useGuidedInterviewActions: false,
      showStatusSelect: true,
      isStatusSelectLockedByInterview: false,
      activeInterviewId,
    }
  }

  const canUseGuided =
    params.interviewsLoadState === "ready" && candidateProfileId != null

  if (!canUseGuided) {
    return {
      showScheduleInterview: false,
      showManageInterview: false,
      showInterviewFeedback,
      useGuidedInterviewActions: false,
      showStatusSelect: true,
      isStatusSelectLockedByInterview: interviewDone !== true,
      activeInterviewId: null,
    }
  }

  const hasActive = activeInterviewId != null

  return {
    showScheduleInterview: !hasActive,
    showManageInterview: hasActive,
    showInterviewFeedback: hasActive && showInterviewFeedback,
    useGuidedInterviewActions: true,
    showStatusSelect: hasInterviewFeedback,
    isStatusSelectLockedByInterview: false,
    activeInterviewId,
  }
}
