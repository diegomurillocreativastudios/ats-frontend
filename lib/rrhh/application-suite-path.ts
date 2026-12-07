/** Ruta de la suite de evaluaciones de una postulación; `assignmentId` abre esa pestaña. */
export function buildApplicationSuitePath(
  vacancyId: string,
  candidateProfileId: string,
  applicationId: string,
  assignmentId?: string | null,
): string {
  const params = new URLSearchParams({ applicationId })
  if (assignmentId) params.set("assignmentId", assignmentId)
  return `/portal-rrhh/vacantes/${encodeURIComponent(vacancyId)}/candidatos/${encodeURIComponent(candidateProfileId)}/evaluaciones?${params.toString()}`
}
