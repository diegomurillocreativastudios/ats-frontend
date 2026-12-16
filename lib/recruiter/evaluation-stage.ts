/**
 * Identity of the unique evaluation stage is the `isEvaluationStage` flag only.
 * Never match on persisted names such as "Evaluation" or "Evaluación".
 */

export interface EvaluationStageFlags {
  final?: boolean
  isHiredStage?: boolean
  isInterviewStage?: boolean
  isEvaluationStage?: boolean
}

/**
 * Reads the evaluation-stage flag from a catalog payload (camelCase, snake_case, or PascalCase).
 */
export function readIsEvaluationStageFromApi(
  item: Record<string, unknown> | null | undefined
): boolean {
  if (item == null) return false
  return Boolean(
    item.isEvaluationStage ??
      item.is_evaluation_stage ??
      item.IsEvaluationStage
  )
}

export function isEvaluationPipelineStage(
  stage: Pick<EvaluationStageFlags, "isEvaluationStage"> | null | undefined
): boolean {
  return stage?.isEvaluationStage === true
}

/**
 * Backend rejects combining the evaluation stage with interview, final, or hired.
 */
export function canEnableEvaluationStage(
  stage:
    | Pick<EvaluationStageFlags, "final" | "isHiredStage" | "isInterviewStage">
    | null
    | undefined
): boolean {
  if (stage == null) return false
  return (
    stage.final !== true &&
    stage.isHiredStage !== true &&
    stage.isInterviewStage !== true
  )
}

/**
 * Optimistic catalog update: enabling evaluation on one stage clears the flag on the rest.
 * Disabling only clears the target (zero evaluation stages is allowed).
 */
export function applyEvaluationStageToggleLocal<
  T extends { id: string; isEvaluationStage?: boolean },
>(stages: readonly T[], stageId: string, newValue: boolean): T[] {
  const targetId = String(stageId)
  return stages.map((stage) => {
    if (String(stage.id) === targetId) {
      return { ...stage, isEvaluationStage: newValue }
    }
    if (newValue) return { ...stage, isEvaluationStage: false }
    return stage
  })
}
