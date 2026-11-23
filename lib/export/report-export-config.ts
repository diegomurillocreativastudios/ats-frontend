import type { ExportXlsxParams } from "@/lib/export/export-xlsx"

const REPORTS_PREFIX = "/api/recruiter/reports"

interface ReportExportConfig {
  endpoint: string
  /** Query params que acepta el export (sin page ni pageSize). */
  filters: readonly string[]
}

export const REPORT_EXPORT_CONFIG: Record<string, ReportExportConfig> = {
  "vacancy-progress-by-client": {
    endpoint: `${REPORTS_PREFIX}/vacancy-progress-by-client/export`,
    filters: [
      "clientId",
      "vacancyStatus",
      "dateFrom",
      "dateTo",
      "vacancyId",
      "sortBy",
      "sortDirection",
    ],
  },
  "candidate-status-by-stage": {
    endpoint: `${REPORTS_PREFIX}/candidate-status-by-stage/export`,
    filters: [
      "clientId",
      "vacancyId",
      "stageId",
      "dateFrom",
      "dateTo",
      "recruiterId",
      "recruiterOwnerUserId",
      "minDaysInStage",
    ],
  },
  "recruitment-sources": {
    endpoint: `${REPORTS_PREFIX}/recruitment-sources/export`,
    filters: ["clientId", "vacancyId", "dateFrom", "dateTo", "groupBy"],
  },
  "time-to-hire-kpi": {
    endpoint: `${REPORTS_PREFIX}/time-to-hire-kpi/export`,
    filters: [
      "clientId",
      "vacancyId",
      "dateFrom",
      "dateTo",
      "recruiterOwnerUserId",
      "includeOpenVacancies",
    ],
  },
  "recruiter-productivity": {
    endpoint: `${REPORTS_PREFIX}/recruiter-productivity/export`,
    filters: ["clientId", "vacancyId", "dateFrom", "dateTo", "userId"],
  },
  "salary-expectations": {
    endpoint: `${REPORTS_PREFIX}/salary-expectations/export`,
    filters: [
      "clientId",
      "vacancyId",
      "candidateId",
      "stageId",
      "salaryMin",
      "salaryMax",
      "dateFrom",
      "dateTo",
    ],
  },
}

export function getReportExportEndpoint(reportKey: string): string | null {
  return REPORT_EXPORT_CONFIG[reportKey.trim()]?.endpoint ?? null
}

/**
 * Filtros aplicados en la vista → query del export. Solo pasan las claves que
 * el export acepta; `companyId` (alias en el catálogo) se envía como `clientId`.
 */
export function buildReportExportParams(
  reportKey: string,
  applied: Record<string, unknown>
): ExportXlsxParams {
  const config = REPORT_EXPORT_CONFIG[reportKey.trim()]
  if (!config) return {}
  const source: Record<string, unknown> = { ...applied }
  if (source.clientId == null || String(source.clientId).trim() === "") {
    if (source.companyId != null) source.clientId = source.companyId
  }
  const out: ExportXlsxParams = {}
  for (const key of config.filters) {
    const value = source[key]
    if (value == null) continue
    if (typeof value === "object") continue
    const s = String(value).trim()
    if (s !== "") out[key] = s
  }
  return out
}
