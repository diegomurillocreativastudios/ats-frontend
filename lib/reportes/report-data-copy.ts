import { isEnglishLocale } from "@/lib/platform-locale-format"

const HEADER_EN: Record<string, string> = {
  Cliente: "Client",
  Vacante: "Vacancy",
  Estatus: "Status",
  Apertura: "Opened",
  Cierre: "Closed",
  Candidatos: "Candidates",
  "En entrevista": "In interview",
  Finalistas: "Finalists",
  Contratados: "Hired",
  "Días promedio para cierre": "Average days to fill",
  "% Avance": "% Progress",
  "Score IA prom.": "Avg. AI score",
  "Con análisis IA": "With AI analysis",
  Candidato: "Candidate",
  "Etapa actual": "Current stage",
  Estado: "Status",
  "Días en etapa": "Days in stage",
  "Último movimiento": "Last move",
  Evaluación: "Evaluation",
  Resultado: "Result",
  Evaluado: "Evaluated",
  Evaluador: "Evaluator",
  Fuente: "Source",
  Entrevistados: "Interviewed",
  "% Conversión": "% Conversion",
  "Primera contratación": "First hire",
  "TTF (días)": "TTF (days)",
  "TTH (días)": "TTH (days)",
  "Días abierta": "Days open",
  "SLA roto": "SLA breached",
  Etapa: "Stage",
  "Pretensión (USD)": "Expectation (USD)",
  "Rango mín. (USD)": "Min. range (USD)",
  "Rango máx. (USD)": "Max. range (USD)",
  "En rango": "In range",
  "Brecha (USD)": "Gap (USD)",
  Aplicado: "Applied",
  Reclutador: "Recruiter",
  Correo: "Email",
  Rol: "Role",
  "Admin / Reclutador": "Admin / Recruiter",
  Aplicaciones: "Applications",
  "Vacantes abiertas": "Open vacancies",
  "Entrevistas prog.": "Interviews scheduled",
  "Entrevistas compl.": "Interviews completed",
  "Mov. de etapa": "Stage moves",
  Contrataciones: "Hires",
  "TTH prom. (días)": "Avg. TTH (days)",
  "Score IA": "AI score",
  Nivel: "Level",
  Analizado: "Analyzed",
}

const EMPTY_EN: Record<string, string> = {
  "No hay vacantes que coincidan con los filtros seleccionados.":
    "No vacancies match the selected filters.",
  "No hay candidatos que coincidan con los filtros seleccionados.":
    "No candidates match the selected filters.",
  "No hay evaluaciones técnicas para los filtros seleccionados.":
    "No technical evaluations match the selected filters.",
  "No hay datos de fuentes para el rango seleccionado.":
    "No source data for the selected range.",
  "No hay datos de time-to-hire para los filtros seleccionados.":
    "No time-to-hire data for the selected filters.",
  "No hay aplicaciones con pretensión salarial para los filtros seleccionados.":
    "No applications with salary expectations match the selected filters.",
  "No hay reclutadores que coincidan con los filtros seleccionados.":
    "No recruiters match the selected filters.",
  "No hay scores preliminares para los filtros seleccionados.":
    "No preliminary scores match the selected filters.",
  "El endpoint no devolvió filas para los filtros aplicados.":
    "The endpoint returned no rows for the applied filters.",
}

export function translateReportHeader(header: string, locale?: string | null): string {
  if (!isEnglishLocale(locale)) return header
  return HEADER_EN[header] ?? header
}

export function translateReportEmptyMessage(
  message: string,
  locale?: string | null,
): string {
  if (!isEnglishLocale(locale)) return message
  return EMPTY_EN[message] ?? message
}

export function recruiterRoleLabel(
  isAdmin: boolean,
  isRecruiter: boolean,
  locale?: string | null,
): string {
  if (isAdmin && isRecruiter) {
    return isEnglishLocale(locale) ? "Admin / Recruiter" : "Admin / Reclutador"
  }
  if (isAdmin) return "Admin"
  if (isRecruiter) return isEnglishLocale(locale) ? "Recruiter" : "Reclutador"
  return "—"
}
