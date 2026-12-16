import { apiClient } from "@/lib/api"

/**
 * T2848: desbloquea el siguiente intento cuando el último ya se envió y quedan intentos.
 * POST /api/recruiter/assessments/assignments/{id}/authorize-retry
 * Los errores 400/409 llegan sin `code` (`{ message }`); la UI muestra un texto propio.
 */
export async function authorizeAssessmentRetry(assignmentId: string): Promise<void> {
  const id = String(assignmentId ?? "").trim()
  if (!id) throw new Error("assignmentId required")
  await apiClient.post(
    `/api/recruiter/assessments/assignments/${encodeURIComponent(id)}/authorize-retry`,
    {},
  )
}
