import { isEnglishLocale } from "@/lib/platform-locale-format"

export function executiveSummaryPdfCopy(locale?: string | null) {
  const en = isEnglishLocale(locale)
  return {
    title: en ? "Executive reports summary" : "Resumen ejecutivo de reportes",
    subtitle: en
      ? "Overview of clients, vacancies, candidates, interviews, evaluations and recruitment sources."
      : "Vista general del estado de clientes, vacantes, candidatos, entrevistas, evaluaciones y fuentes de reclutamiento.",
    client: en ? "Client" : "Cliente",
    all: en ? "All" : "Todos",
    period: en ? "Period" : "Período",
    clients: en ? "Clients" : "Clientes",
    clientsHelp: en ? "Clients registered in the period" : "Clientes registrados en el período",
    vacancies: en ? "Vacancies" : "Vacantes",
    vacanciesHelp: en ? "Vacancies created" : "Vacantes creadas",
    openVacancies: en ? "Open vacancies" : "Vacantes abiertas",
    openVacanciesHelp: en ? "Currently active processes" : "Procesos activos actualmente",
    candidates: en ? "Candidates" : "Candidatos",
    candidatesHelp: en ? "Registered candidates" : "Candidatos registrados",
    hired: en ? "Hired" : "Contratados",
    hiredHelp: en
      ? "Candidates finalized as hired"
      : "Candidatos finalizados como contratados",
    vacancyStatus: en ? "Vacancy status" : "Estado de vacantes",
    vacancyStatusHelp: en
      ? "Distribution between open and closed vacancies in the period."
      : "Distribución entre vacantes abiertas y cerradas en el período.",
    open: en ? "Open" : "Abiertas",
    closed: en ? "Closed" : "Cerradas",
    allOpenNote: en
      ? "100% of vacancies in the period are still open; no closures have been recorded yet."
      : "El 100% de las vacantes del período siguen abiertas; aún no hay cierres registrados.",
    avgProgress: en ? "Average vacancy progress" : "Progreso promedio de vacantes",
    avgProgressHelp: en
      ? "Overall average progress of active processes."
      : "Avance promedio general de los procesos activos.",
    earlyStage: en
      ? "Early stage: most processes still have more work ahead relative to overall progress."
      : "Etapa temprana: la mayoría de los procesos aún concentra trabajo por delante respecto al avance global.",
    matchTitle: en ? "Average preliminary match" : "Emparejamiento preliminar medio",
    matchHelp: en
      ? "Average preliminary match score between candidates and vacancies."
      : "Score promedio de coincidencia preliminar entre candidatos y vacantes.",
    matchHigh: en ? "High match level" : "Alto nivel de coincidencia",
    matchMid: en ? "Moderate match" : "Coincidencia moderada",
    matchLow: en ? "Low match" : "Coincidencia baja",
    flowTitle: en ? "Candidate flow" : "Flujo de candidatos",
    flowHelp: en
      ? "Registered, in interview and hired."
      : "Registrados, en entrevista y contratados.",
    registered: en ? "Registered" : "Registrados",
    inInterview: en ? "In interview" : "En entrevista",
    ofTotal: en ? "of total candidates" : "del total de candidatos",
    noInterviewOrHired: en
      ? "There are currently no candidates in interview or hired."
      : "Actualmente no hay candidatos en entrevista ni contratados.",
    technicalTitle: en ? "Technical evaluations" : "Evaluaciones técnicas",
    technicalHelp: en
      ? "Follow-up of completed evaluations and pass rate."
      : "Seguimiento de evaluaciones completadas y tasa de aprobación.",
    technicalCompleted: (n: number) =>
      en ? `${n} evaluations completed` : `${n} evaluaciones completadas`,
    technicalEmpty: en
      ? "There are no completed technical evaluations yet."
      : "Aún no hay evaluaciones técnicas completadas.",
    passRate: (value: string) => (en ? `Pass rate: ${value}` : `Tasa de aprobación: ${value}`),
    passRateEmpty: en
      ? "When results exist, the pass rate will appear here."
      : "Cuando existan resultados, aquí se mostrará la tasa de aprobación.",
    topSource: en ? "Main recruitment source" : "Fuente principal de captación",
    topSourceHelp: en
      ? "Channel with the most activity in the selected period."
      : "Canal con mayor actividad registrada en el período seleccionado.",
    noSource: en ? "No source recorded" : "Sin fuente registrada",
    findings: en ? "Period findings" : "Hallazgos del período",
    findingOpen: en
      ? "All registered vacancies are open."
      : "Todas las vacantes registradas se encuentran abiertas.",
    findingMatch: (value: string) =>
      en
        ? `The average preliminary match is high: ${value}.`
        : `El emparejamiento preliminar promedio es alto: ${value}.`,
    findingNoInterview: en
      ? "There are no candidates in interview or hired yet."
      : "Aún no hay candidatos en entrevista ni contratados.",
    footer: en
      ? "Report generated from the recruitment portal."
      : "Reporte generado desde el portal de reclutamiento.",
    generated: en ? "Generated" : "Generado",
  }
}
