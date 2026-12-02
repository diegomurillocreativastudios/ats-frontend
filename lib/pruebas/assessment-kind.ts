import type { AssessmentKind } from "@/lib/pruebas/types"

/**
 * Portal Pruebas only offers technical assessments until other kinds are enabled.
 */
export const PORTAL_ASSESSMENT_KIND = "technical" satisfies AssessmentKind

export function isPortalAssessmentKind(kind: AssessmentKind): boolean {
  return kind === PORTAL_ASSESSMENT_KIND
}

/**
 * Kinds listed in Evaluaciones, Vinculaciones and Asignaciones. Psychometric
 * tests (IPIP company copies, T2857) show there too; creation, Resultados and
 * Reportes stay technical until IPIP scoring lands.
 */
export const PORTAL_LISTED_ASSESSMENT_KINDS: readonly AssessmentKind[] = [
  "technical",
  "psychometric",
]

export function isPortalListedKind(kind: AssessmentKind): boolean {
  return PORTAL_LISTED_ASSESSMENT_KINDS.includes(kind)
}
