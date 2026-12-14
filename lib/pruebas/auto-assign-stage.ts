import { getSendErrorCode } from "@/lib/api/recruiter-assessment-stage-send"
import type { VacancyAssessmentTab } from "@/lib/api/recruiter-assessment-wizard"
import type { RecruiterStageOption } from "@/lib/api/recruiter-companies"

/**
 * Etapas elegibles para el envío automático: el backend rechaza (400 `stage_invalid`)
 * las finales (incluye "rechazado") y la de contratación. Ordenadas por `orderIndex`.
 */
export function eligibleAutoAssignStages(
  stages: readonly RecruiterStageOption[],
): RecruiterStageOption[] {
  return stages
    .filter((stage) => !stage.final && !stage.isHiredStage)
    .sort((a, b) => a.orderIndex - b.orderIndex)
}

export type AutoAssignErrorKey = "failed" | "stageInvalid" | "linkMissing" | "forbidden"

/** Clave i18n (`RecruiterPortal.autoAssignStage.errors.*`) para un fallo del PATCH. */
export function autoAssignErrorKey(error: unknown): AutoAssignErrorKey {
  const code = getSendErrorCode(error)
  if (code === "stage_invalid") return "stageInvalid"
  if (code === "link_missing") return "linkMissing"
  if (code === "forbidden") return "forbidden"
  return "failed"
}

/**
 * Ids de etapa en las que alguna prueba activa de la vacante tiene su etapa de envío
 * efectiva (`effectiveAutoAssignStage`). Solo cuentan pruebas con enlace activo.
 */
export function assessmentStageIdsFromTab(
  tab: Pick<VacancyAssessmentTab, "tests"> | null | undefined,
): Set<string> {
  const ids = new Set<string>()
  for (const test of tab?.tests ?? []) {
    const stageId = test.effectiveAutoAssignStage?.id
    if (test.linkId && test.linkActive && stageId) ids.add(String(stageId))
  }
  return ids
}

/**
 * Visibilidad del botón de envío manual en la tarjeta del kanban: columna de evaluación
 * (flag legado) o columna que es la etapa de envío de alguna prueba activa.
 */
export function shouldShowAssessmentSendButton(params: {
  isEvaluationStage: boolean
  hasAssessmentsForStage: boolean
  applicationId: string | null | undefined
  readOnly: boolean
}): boolean {
  const { isEvaluationStage, hasAssessmentsForStage, applicationId, readOnly } = params
  return (isEvaluationStage || hasAssessmentsForStage) && Boolean(applicationId) && !readOnly
}
