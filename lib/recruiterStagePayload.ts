/**
 * Cuerpo PUT /api/recruiter/stages/{stageId}.
 * Omite `isInterviewStage` e `isEvaluationStage`: si se enviaran `false` por
 * defecto al editar nombre u orden, el backend podría apagar esas etapas.
 * Esos flags solo se mutan con PATCH `/interview-stage` y `/evaluation-stage`;
 * omitirlos conserva el valor actual.
 */
export const buildRecruiterStagePutPayload = (stage) => {
  const rawOrder = stage?.orderIndex ?? stage?.order
  const orderIndex = Number(rawOrder)
  return {
    name: stage?.name ?? "",
    orderIndex: Number.isFinite(orderIndex) ? orderIndex : 1,
    isDefault: Boolean(stage?.isDefault),
    final: Boolean(stage?.final),
    isHiredStage: Boolean(stage?.isHiredStage),
  }
}
