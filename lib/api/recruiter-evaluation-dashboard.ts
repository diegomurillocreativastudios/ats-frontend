import { apiClient, type ApiClientError } from "@/lib/api"

export type EvaluationAxisKey =
  | "cv"
  | "technical"
  | "psychometric"
  | "interview"

export type EvaluationTestCategory = "Technical" | "Psychometric"

export type EvaluationTestStatus =
  | "Pending"
  | "InProgress"
  | "Completed"
  | "Expired"
  | "Cancelled"

export type EvaluationPsychometricTraitLevel = "low" | "medium" | "high"

export interface EvaluationAxisDto {
  key: EvaluationAxisKey
  percent: number | null
  provisional: boolean
  weight: number
}

export interface EvaluationRankingDto {
  initialPosition: number | null
  finalPosition: number | null
  initialRankedCount: number
  finalRankedCount: number
  positionChange: number | null
}

export interface EvaluationTestDto {
  category: EvaluationTestCategory
  title: string
  status: EvaluationTestStatus
  percent: number | null
  passed: boolean | null
  provisional: boolean
  pendingManualReview: boolean
  assignmentId: string
}

export interface EvaluationPsychometricTraitDto {
  key: string
  displayName: string
  percent: number
  level: EvaluationPsychometricTraitLevel
}

export interface EvaluationAiSummaryDto {
  category: string
  title: string
  overview: string
}

export interface EvaluationReportDto {
  strongestAxisKey: EvaluationAxisKey | null
  weakestAxisKey: EvaluationAxisKey | null
  missingAxisKeys: EvaluationAxisKey[]
  positionChange: number | null
  testsTotal: number
  testsCompleted: number
  testsPassed: number
  testsFailed: number
  testsPendingReview: number
  aiSummaries: EvaluationAiSummaryDto[]
  highlights: string[]
}

export interface EvaluationDashboardDto {
  applicationId: string
  vacancyId: string
  vacancyTitle: string
  candidateProfileId: string
  candidateName: string
  generatedAtUtc: string
  axes: EvaluationAxisDto[]
  overallPercent: number | null
  ranking: EvaluationRankingDto
  tests: EvaluationTestDto[]
  psychometricTraits: EvaluationPsychometricTraitDto[]
  report: EvaluationReportDto
}

/** One selectable vacancy for the evaluation-dashboard filter (active, non-withdrawn counts only). */
export interface EvaluationDashboardVacancyOptionDto {
  vacancyId: string
  title: string
  candidateCount: number
}

/** Average of one axis across the filtered set. `averagePercent` null means "Sin datos". */
export interface EvaluationDashboardAxisAverageDto {
  key: EvaluationAxisKey
  averagePercent: number | null
  sampleCount: number
}

/** One score-distribution bucket. `bucket` is a 10-point range label ("0-10"…"90-100") or "none". */
export interface EvaluationDashboardDistributionBucketDto {
  bucket: string
  count: number
}

/** Count of candidates by ranking movement across the filtered set. */
export interface EvaluationDashboardRankingChangeDto {
  improved: number
  declined: number
  unchanged: number
  unranked: number
}

/** Test totals across the filtered set. */
export interface EvaluationDashboardTestCountsDto {
  assigned: number
  completed: number
  passed: number
  failed: number
  pendingReview: number
}

/** Per-vacancy axis average inside an aggregate cut. */
export interface EvaluationDashboardVacancyAxisAverageDto {
  key: EvaluationAxisKey
  avgPercent: number | null
  sampleCount: number
}

/** Aggregates scoped to a single vacancy (ranking stays per-vacancy). */
export interface EvaluationDashboardVacancyAggregateDto {
  vacancyId: string
  vacancyTitle: string
  candidateCount: number
  axes: EvaluationDashboardVacancyAxisAverageDto[]
  /** Map of test status -> count (e.g. { Completed: 4, Pending: 2 }). */
  testsByStatus: Record<string, number>
}

/** One soft-skill variable (row/column) of the correlation matrix. */
export interface EvaluationDashboardCorrelationVariableDto {
  key: string
  label: string
}

/**
 * Pearson correlation of soft-skill scores. `matrix[i][j]` is r between variables i and j.
 * Null (or sampleCount < minSample) means there are too few candidates with data.
 */
export interface EvaluationDashboardCorrelationDto {
  variables: EvaluationDashboardCorrelationVariableDto[]
  matrix: number[][]
  sampleCount: number
  minSample: number
}

/** Server-computed aggregates across every filtered row (not just the current page). */
export interface EvaluationDashboardAggregatesDto {
  overallAveragePercent: number | null
  axisAverages: EvaluationDashboardAxisAverageDto[]
  distribution: EvaluationDashboardDistributionBucketDto[]
  rankingChange: EvaluationDashboardRankingChangeDto
  /** Highlight code (snake_case) -> candidate count. Translate codes with i18n. */
  highlightCounts: Record<string, number>
  tests: EvaluationDashboardTestCountsDto
  byVacancy: EvaluationDashboardVacancyAggregateDto[]
  correlation: EvaluationDashboardCorrelationDto | null
}

/** One page of the evaluation dashboard listing plus aggregates over the whole filtered set. */
export interface EvaluationDashboardPageDto {
  generatedAtUtc: string
  items: EvaluationDashboardDto[]
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
  aggregates: EvaluationDashboardAggregatesDto
}

/** True when the dashboard endpoint returned HTTP 404 (not found / deleted vacancy / out of tenant scope). */
export function isEvaluationDashboardNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as ApiClientError).status === 404
  )
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function asNumberRecord(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  const out: Record<string, number> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const n = Number(raw)
    if (Number.isFinite(n)) out[key] = n
  }
  return out
}

function normalizeAggregates(
  raw: unknown,
): EvaluationDashboardAggregatesDto {
  const r = (raw ?? {}) as Partial<EvaluationDashboardAggregatesDto>
  const rankingChange = (r.rankingChange ?? {}) as Partial<EvaluationDashboardRankingChangeDto>
  const tests = (r.tests ?? {}) as Partial<EvaluationDashboardTestCountsDto>
  const correlationRaw = r.correlation as
    | Partial<EvaluationDashboardCorrelationDto>
    | null
    | undefined
  const correlation =
    correlationRaw == null
      ? null
      : {
          variables: asArray<EvaluationDashboardCorrelationVariableDto>(
            correlationRaw.variables,
          ),
          matrix: asArray<number[]>(correlationRaw.matrix),
          sampleCount: Number(correlationRaw.sampleCount ?? 0),
          minSample: Number(correlationRaw.minSample ?? 0),
        }
  return {
    overallAveragePercent: r.overallAveragePercent ?? null,
    axisAverages: asArray<EvaluationDashboardAxisAverageDto>(r.axisAverages),
    distribution: asArray<EvaluationDashboardDistributionBucketDto>(
      r.distribution,
    ),
    rankingChange: {
      improved: Number(rankingChange.improved ?? 0),
      declined: Number(rankingChange.declined ?? 0),
      unchanged: Number(rankingChange.unchanged ?? 0),
      unranked: Number(rankingChange.unranked ?? 0),
    },
    highlightCounts: asNumberRecord(r.highlightCounts),
    tests: {
      assigned: Number(tests.assigned ?? 0),
      completed: Number(tests.completed ?? 0),
      passed: Number(tests.passed ?? 0),
      failed: Number(tests.failed ?? 0),
      pendingReview: Number(tests.pendingReview ?? 0),
    },
    byVacancy: asArray<EvaluationDashboardVacancyAggregateDto>(
      r.byVacancy,
    ).map((vacancy) => ({
      ...vacancy,
      axes: asArray<EvaluationDashboardVacancyAxisAverageDto>(vacancy.axes),
      testsByStatus: asNumberRecord(vacancy.testsByStatus),
    })),
    correlation,
  }
}

/** Coerces nullable arrays and nested shapes so the UI never guards against null collections. */
export function normalizeEvaluationDashboardPage(
  raw: unknown,
): EvaluationDashboardPageDto {
  const r = (raw ?? {}) as Partial<EvaluationDashboardPageDto>
  const items = asArray<EvaluationDashboardDto>(r.items).map((item) => ({
    ...item,
    axes: asArray<EvaluationAxisDto>(item.axes),
    tests: asArray<EvaluationTestDto>(item.tests),
    psychometricTraits: asArray<EvaluationPsychometricTraitDto>(
      item.psychometricTraits,
    ),
    report: {
      ...item.report,
      missingAxisKeys: asArray<EvaluationAxisKey>(item.report?.missingAxisKeys),
      aiSummaries: asArray<EvaluationAiSummaryDto>(item.report?.aiSummaries),
      highlights: asArray<string>(item.report?.highlights),
    },
  }))
  return {
    generatedAtUtc: r.generatedAtUtc ?? "",
    items,
    page: Number(r.page ?? 1),
    pageSize: Number(r.pageSize ?? items.length),
    totalCount: Number(r.totalCount ?? items.length),
    totalPages: Number(r.totalPages ?? 1),
    aggregates: normalizeAggregates(r.aggregates),
  }
}

/** Fetches the read-only candidate evaluation dashboard for one application (drawer detail). */
export async function fetchEvaluationDashboard(
  applicationId: string,
): Promise<EvaluationDashboardDto> {
  const raw = await apiClient.get(
    `/api/recruiter/applications/${encodeURIComponent(applicationId)}/evaluation-dashboard`,
  )
  return raw as EvaluationDashboardDto
}

/**
 * Fetches one page of evaluation dashboards plus server-computed aggregates.
 * `query` is the already-serialized query string (without leading `?`); pass "" for defaults.
 */
export async function fetchEvaluationDashboardRaw(query: string): Promise<unknown> {
  const suffix = query ? `?${query}` : ""
  return apiClient.get(`/api/recruiter/evaluation-dashboard${suffix}`)
}

/** Fetches the candidate-evaluation report. `query` has no leading `?`. */
export async function fetchEvaluationReportRaw(query: string): Promise<unknown> {
  const suffix = query ? `?${query}` : ""
  return apiClient.get(`/api/recruiter/evaluation-dashboard/report${suffix}`)
}

export async function fetchEvaluationDashboardPage(
  query: string,
): Promise<EvaluationDashboardPageDto> {
  const raw = await fetchEvaluationDashboardRaw(query)
  return normalizeEvaluationDashboardPage(raw)
}

/** Lists readable, non-deleted vacancies with active application counts for the filter. */
export async function fetchEvaluationDashboardVacancies(): Promise<
  EvaluationDashboardVacancyOptionDto[]
> {
  const raw = await apiClient.get("/api/recruiter/evaluation-dashboard/vacancies")
  return asArray<Partial<EvaluationDashboardVacancyOptionDto>>(raw)
    .filter((option) => typeof option?.vacancyId === "string" && option.vacancyId)
    .map((option) => ({
      vacancyId: option.vacancyId as string,
      title: option.title ?? "",
      candidateCount: Number(option.candidateCount ?? 0),
    }))
}
