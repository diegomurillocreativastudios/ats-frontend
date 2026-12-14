/** Ruta de la suite de evaluaciones de una postulación; `assignmentId` abre esa pestaña; `returnTo` es la pantalla de origen. */
export function buildApplicationSuitePath(
  vacancyId: string,
  candidateProfileId: string,
  applicationId: string,
  assignmentId?: string | null,
  returnTo?: string | null,
): string {
  const params = new URLSearchParams({ applicationId })
  if (assignmentId) params.set("assignmentId", assignmentId)
  if (returnTo) params.set("returnTo", returnTo)
  return `/portal-rrhh/vacantes/${encodeURIComponent(vacancyId)}/candidatos/${encodeURIComponent(candidateProfileId)}/evaluaciones?${params.toString()}`
}
