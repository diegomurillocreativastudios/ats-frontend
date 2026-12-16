import { apiClient } from "@/lib/api"

/**
 * POST /api/candidate/applications/{id}/withdraw.
 * Lanza `ApiClientError` (con `status` y `body`) en respuestas no exitosas.
 */
export async function withdrawCandidateApplication(
  applicationId: string
): Promise<void> {
  const id = applicationId.trim()
  if (!id) throw new Error("applicationId vacío")
  await apiClient.post(
    `/api/candidate/applications/${encodeURIComponent(id)}/withdraw`,
    {}
  )
}
