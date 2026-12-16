import type {
  EvaluationAxisKey,
  EvaluationDashboardCorrelationDto,
  EvaluationDashboardDistributionBucketDto,
  EvaluationDashboardDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import {
  fetchEvaluationDashboardPage,
  fetchEvaluationDashboardRaw,
  fetchEvaluationReportRaw,
  normalizeEvaluationDashboardPage,
  type EvaluationDashboardPageDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import {
  adaptLegacyEvaluationDashboardPage,
  candidateSelectionKey,
  isCandidateEvaluationReport,
  modelFromReport,
  parseCandidateEvaluationReport,
  type CandidateEvaluationReport,
  type EvaluationOverviewModel,
} from "@/lib/rrhh/candidate-evaluation-report"
import {
  QUERY_FETCH_ALL_MAX_PAGES,
  QUERY_FETCH_ALL_PAGE_SIZE,
  QUERY_PAGE_SIZE_OPTIONS,
} from "@/lib/api/query-paging"
import {
  EVALUATION_AXIS_ORDER,
  resolveHighlightCode,
  type EvaluationHighlightCode,
} from "@/lib/rrhh/evaluation-dashboard"

/**
 * The evaluation dashboard is fully server-driven: filters, sort and paging map to the
 * `/api/recruiter/evaluation-dashboard` query, and every KPI / chart reads the aggregates the
 * server returns for the whole filtered set. This module only owns the URL ↔ filter mapping,
 * the API query builder and a few presentational helpers. No client-side aggregation lives here.
 */

/** Test status filter value. Matches the server `testStatus` query parameter (single value). */
export type EvaluationTestStatusFilter = "none" | "pending" | "failed" | "passed"

/** Ranking movement filter value. Matches the server `rankingChange` query parameter (single value). */
export type EvaluationRankChangeFilter = "improved" | "declined" | "unchanged"

/** Sort column. Sent verbatim as the server `sortBy` query parameter. */
export type EvaluationOverviewSortKey =
  | "initialPosition"
  | "finalPosition"
  | "name"
  | "vacancy"
  | "cv"
  | "technical"
  | "psychometric"
  | "interview"
  | "overall"

export type EvaluationOverviewSortDir = "asc" | "desc"

export interface EvaluationOverviewFilters {
  vacancyIds: string[]
  search: string
  minScore: number
  maxScore: number
  testStatus: EvaluationTestStatusFilter | null
  axesWithData: EvaluationAxisKey[]
  axesMissing: EvaluationAxisKey[]
  provisionalOnly: boolean
  rankingChange: EvaluationRankChangeFilter | null
  sortBy: EvaluationOverviewSortKey
  sortDir: EvaluationOverviewSortDir
  page: number
  pageSize: number
  /** Drawer selection. Client-only: never sent to the list endpoint. */
  applicationId: string | null
}

const DEFAULT_MIN = 0
const DEFAULT_MAX = 100
const DEFAULT_SORT: EvaluationOverviewSortKey = "finalPosition"
const DEFAULT_SORT_DIR: EvaluationOverviewSortDir = "asc"
export const EVALUATION_OVERVIEW_DEFAULT_PAGE_SIZE = QUERY_PAGE_SIZE_OPTIONS[0]

const SORT_KEYS: ReadonlySet<string> = new Set([
  "initialPosition",
  "finalPosition",
  "name",
  "vacancy",
  "cv",
  "technical",
  "psychometric",
  "interview",
  "overall",
])

const TEST_STATUS_VALUES: ReadonlySet<string> = new Set([
  "none",
  "pending",
  "failed",
  "passed",
])

const RANK_CHANGE_VALUES: ReadonlySet<string> = new Set([
  "improved",
  "declined",
  "unchanged",
])

const AXIS_KEY_SET: ReadonlySet<string> = new Set(EVALUATION_AXIS_ORDER)

/** Order in which aggregated findings are listed (most actionable first). */
export const FINDING_ORDER: readonly EvaluationHighlightCode[] = [
  "ranking_improved",
  "ranking_declined",
  "tests_failed",
  "tests_pending_review",
  "missing_axes",
  "no_axis_data",
  "ranking_unchanged",
  "no_tests",
] as const

export interface EvaluationFindingCount {
  code: EvaluationHighlightCode
  count: number
}

export interface EvaluationDistribution {
  /** Numeric 10-point buckets in server order (e.g. "0-10" … "90-100"). */
  bins: { label: string; count: number }[]
  /** Candidates without an overall score ("none" bucket) — rendered as "Sin datos". */
  noneCount: number
}

export interface EvaluationCorrelationStrongestPair {
  rowLabel: string
  colLabel: string
  r: number
}

/** Default filters for the evaluation overview (no URL params). */
export function createDefaultEvaluationOverviewFilters(): EvaluationOverviewFilters {
  return {
    vacancyIds: [],
    search: "",
    minScore: DEFAULT_MIN,
    maxScore: DEFAULT_MAX,
    testStatus: null,
    axesWithData: [],
    axesMissing: [],
    provisionalOnly: false,
    rankingChange: null,
    sortBy: DEFAULT_SORT,
    sortDir: DEFAULT_SORT_DIR,
    page: 1,
    pageSize: EVALUATION_OVERVIEW_DEFAULT_PAGE_SIZE,
    applicationId: null,
  }
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MIN
  return Math.min(DEFAULT_MAX, Math.max(DEFAULT_MIN, value))
}

function parseScoreParam(raw: string | null, fallback: number): number {
  if (raw == null || raw.trim() === "") return fallback
  const parsed = Number(raw)
  return clampScore(parsed)
}

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (raw == null || raw.trim() === "") return fallback
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.floor(parsed)
}

function getAll(params: URLSearchParams, key: string): string[] {
  return params
    .getAll(key)
    .map((value) => value.trim())
    .filter(Boolean)
}

function parseAxisList(params: URLSearchParams, key: string): EvaluationAxisKey[] {
  const set = new Set(
    getAll(params, key).filter((value): value is EvaluationAxisKey =>
      AXIS_KEY_SET.has(value),
    ),
  )
  return EVALUATION_AXIS_ORDER.filter((axis) => set.has(axis))
}

/** Parses overview filters from the current URL search params. */
export function parseEvaluationOverviewSearchParams(
  params: URLSearchParams,
): EvaluationOverviewFilters {
  const defaults = createDefaultEvaluationOverviewFilters()
  let minScore = parseScoreParam(params.get("minScore"), DEFAULT_MIN)
  let maxScore = parseScoreParam(params.get("maxScore"), DEFAULT_MAX)
  if (minScore > maxScore) {
    const swap = minScore
    minScore = maxScore
    maxScore = swap
  }

  const sortRaw = params.get("sortBy")?.trim() ?? ""
  const sortBy = SORT_KEYS.has(sortRaw)
    ? (sortRaw as EvaluationOverviewSortKey)
    : defaults.sortBy

  const dirRaw = params.get("sortDir")?.trim() ?? ""
  const sortDir: EvaluationOverviewSortDir =
    dirRaw === "desc" || dirRaw === "asc" ? dirRaw : defaults.sortDir

  const testStatusRaw = params.get("testStatus")?.trim() ?? ""
  const testStatus = TEST_STATUS_VALUES.has(testStatusRaw)
    ? (testStatusRaw as EvaluationTestStatusFilter)
    : null

  const rankingChangeRaw = params.get("rankingChange")?.trim() ?? ""
  const rankingChange = RANK_CHANGE_VALUES.has(rankingChangeRaw)
    ? (rankingChangeRaw as EvaluationRankChangeFilter)
    : null

  return {
    vacancyIds: Array.from(new Set(getAll(params, "vacancyId"))),
    search: params.get("search")?.trim() ?? "",
    minScore,
    maxScore,
    testStatus,
    axesWithData: parseAxisList(params, "axisWithData"),
    axesMissing: parseAxisList(params, "axisMissing"),
    provisionalOnly: params.get("provisional") === "1",
    rankingChange,
    sortBy,
    sortDir,
    page: parsePositiveInt(params.get("page"), 1),
    pageSize: parsePositiveInt(params.get("pageSize"), defaults.pageSize),
    applicationId: params.get("applicationId")?.trim() || null,
  }
}

/** Serializes overview filters into a URL query string (omits defaults). */
export function serializeEvaluationOverviewFilters(
  filters: EvaluationOverviewFilters,
): string {
  const params = new URLSearchParams()
  const defaults = createDefaultEvaluationOverviewFilters()

  for (const vacancyId of filters.vacancyIds) {
    if (vacancyId.trim()) params.append("vacancyId", vacancyId.trim())
  }

  const search = filters.search.trim()
  if (search) params.set("search", search)

  if (filters.minScore !== DEFAULT_MIN) {
    params.set("minScore", String(clampScore(filters.minScore)))
  }
  if (filters.maxScore !== DEFAULT_MAX) {
    params.set("maxScore", String(clampScore(filters.maxScore)))
  }

  if (filters.testStatus) params.set("testStatus", filters.testStatus)

  for (const axis of filters.axesWithData) params.append("axisWithData", axis)
  for (const axis of filters.axesMissing) params.append("axisMissing", axis)

  if (filters.provisionalOnly) params.set("provisional", "1")

  if (filters.rankingChange) params.set("rankingChange", filters.rankingChange)

  if (filters.sortBy !== defaults.sortBy) params.set("sortBy", filters.sortBy)
  if (filters.sortDir !== defaults.sortDir) params.set("sortDir", filters.sortDir)

  if (filters.page > 1) params.set("page", String(filters.page))
  if (filters.pageSize !== defaults.pageSize) {
    params.set("pageSize", String(filters.pageSize))
  }

  if (filters.applicationId?.trim()) {
    params.set("applicationId", filters.applicationId.trim())
  }

  return params.toString()
}

/**
 * Builds the `/api/recruiter/evaluation-dashboard` query string from the active filters.
 * `applicationId` is intentionally omitted (the drawer uses the per-application endpoint).
 */
export function buildEvaluationDashboardApiQuery(
  filters: EvaluationOverviewFilters,
): string {
  const params = new URLSearchParams()

  for (const vacancyId of filters.vacancyIds) {
    if (vacancyId.trim()) params.append("vacancyIds", vacancyId.trim())
  }

  const search = filters.search.trim()
  if (search) params.set("search", search)

  if (filters.minScore !== DEFAULT_MIN) {
    params.set("minScore", String(clampScore(filters.minScore)))
  }
  if (filters.maxScore !== DEFAULT_MAX) {
    params.set("maxScore", String(clampScore(filters.maxScore)))
  }

  if (filters.testStatus) params.set("testStatus", filters.testStatus)

  for (const axis of filters.axesWithData) params.append("axisWithData", axis)
  for (const axis of filters.axesMissing) params.append("axisMissing", axis)

  if (filters.provisionalOnly) params.set("provisionalOnly", "true")

  if (filters.rankingChange) params.set("rankingChange", filters.rankingChange)

  params.set("sortBy", filters.sortBy)
  params.set("sortDir", filters.sortDir)
  params.set("page", String(Math.max(1, filters.page)))
  params.set("pageSize", String(Math.max(1, filters.pageSize)))

  return params.toString()
}

/**
 * Loads every page of the filtered evaluation dashboard (pageSize 100).
 * Aggregates come from the first response. Does not mutate the caller's filters.
 * Propagates fetch failures so the PDF export can abort.
 */
export async function fetchAllEvaluationDashboardPages(
  filters: EvaluationOverviewFilters,
): Promise<EvaluationDashboardPageDto> {
  const items: EvaluationDashboardDto[] = []
  let first: EvaluationDashboardPageDto | null = null
  let page = 1

  for (;;) {
    const query = buildEvaluationDashboardApiQuery({
      ...filters,
      page,
      pageSize: QUERY_FETCH_ALL_PAGE_SIZE,
    })
    const result = await fetchEvaluationDashboardPage(query)
    if (!first) first = result
    items.push(...result.items)

    const done =
      result.items.length === 0 ||
      items.length >= result.totalCount ||
      page >= result.totalPages ||
      page >= QUERY_FETCH_ALL_MAX_PAGES
    if (done) break
    page += 1
  }

  if (!first) {
    throw new Error("No se pudo cargar el tablero de evaluación.")
  }

  return {
    ...first,
    items,
    page: 1,
    pageSize: items.length,
    totalCount: first.totalCount,
    totalPages: 1,
  }
}

function reportKeepsListFilters(filters: EvaluationOverviewFilters): boolean {
  return (
    filters.search.trim() !== "" ||
    filters.minScore !== DEFAULT_MIN ||
    filters.maxScore !== DEFAULT_MAX ||
    filters.testStatus !== null ||
    filters.axesWithData.length > 0 ||
    filters.axesMissing.length > 0 ||
    filters.provisionalOnly ||
    filters.rankingChange !== null
  )
}

function buildEvaluationReportQuery(filters: EvaluationOverviewFilters): string {
  const params = new URLSearchParams()
  for (const vacancyId of filters.vacancyIds) {
    if (vacancyId.trim()) params.append("vacancyIds", vacancyId.trim())
  }
  params.set("includeTest", "false")
  params.set("rankBy", filters.sortBy === "cv" ? "cv" : "combined")
  return params.toString()
}

function indexReportWithLegacy(
  report: CandidateEvaluationReport,
  page: EvaluationDashboardPageDto,
): EvaluationOverviewModel {
  const allowed = new Set<string>()
  for (const vacancy of report.vacancies) {
    for (const row of vacancy.ranking) {
      allowed.add(candidateSelectionKey(vacancy.vacancyId, row.candidateId))
    }
    for (const row of vacancy.unranked) {
      allowed.add(candidateSelectionKey(vacancy.vacancyId, row.candidateId))
    }
  }
  const items = page.items.filter((item) => {
    const candidateId = item.candidateProfileId?.trim()
    if (!candidateId) return false
    return allowed.has(candidateSelectionKey(item.vacancyId, candidateId))
  })
  const applicationIdByCandidate: Record<string, string> = {}
  for (const item of items) {
    const candidateId = item.candidateProfileId?.trim()
    if (!candidateId) continue
    applicationIdByCandidate[candidateSelectionKey(item.vacancyId, candidateId)] =
      item.applicationId
  }
  return {
    report,
    legacyPage: { ...page, items },
    applicationIdByCandidate,
  }
}

/**
 * Loads the candidate-evaluation report. The report endpoint applies test-data
 * exclusion, display names and vacancy labels. Search and score filters still
 * use the legacy list. A failed report request falls back to that list.
 */
export async function fetchEvaluationOverviewModel(
  filters: EvaluationOverviewFilters,
): Promise<EvaluationOverviewModel> {
  if (!reportKeepsListFilters(filters)) {
    try {
      const raw = await fetchEvaluationReportRaw(buildEvaluationReportQuery(filters))
      if (isCandidateEvaluationReport(raw)) {
        const report = parseCandidateEvaluationReport(raw)
        try {
          const legacy = await fetchAllEvaluationDashboardPages(filters)
          return indexReportWithLegacy(report, legacy)
        } catch {
          return modelFromReport(report)
        }
      }
    } catch {
      // The list below still paints the screen when the report endpoint is unavailable.
    }
  }

  const query = buildEvaluationDashboardApiQuery({
    ...filters,
    page: 1,
    pageSize: QUERY_FETCH_ALL_PAGE_SIZE,
  })
  const raw = await fetchEvaluationDashboardRaw(query)
  if (isCandidateEvaluationReport(raw)) {
    return modelFromReport(parseCandidateEvaluationReport(raw))
  }

  const first = normalizeEvaluationDashboardPage(raw)
  if (first.totalPages <= 1 || first.items.length >= first.totalCount) {
    return adaptLegacyEvaluationDashboardPage(first)
  }
  const full = await fetchAllEvaluationDashboardPages(filters)
  return adaptLegacyEvaluationDashboardPage(full)
}

/** Builds `/portal-rrhh/pruebas` with optional vacancy and application query. */
export function buildEvaluationOverviewPath(options?: {
  vacancyId?: string | null
  applicationId?: string | null
  /** Screen to come back to (kept as `returnTo`). */
  returnTo?: string | null
}): string {
  const params = new URLSearchParams()
  const vacancyId = options?.vacancyId?.trim()
  const applicationId = options?.applicationId?.trim()
  if (vacancyId) params.set("vacancyId", vacancyId)
  if (applicationId) params.set("applicationId", applicationId)
  if (options?.returnTo) params.set("returnTo", options.returnTo)
  const query = params.toString()
  return query ? `/portal-rrhh/pruebas?${query}` : "/portal-rrhh/pruebas"
}

/** Clears filter fields while keeping the open drawer selection; resets paging to page 1. */
export function clearEvaluationOverviewFilters(
  filters: EvaluationOverviewFilters,
): EvaluationOverviewFilters {
  return {
    ...createDefaultEvaluationOverviewFilters(),
    pageSize: filters.pageSize,
    applicationId: filters.applicationId,
  }
}

/** True when any filter (other than sort / paging / drawer selection) is active. */
export function hasActiveEvaluationOverviewFilters(
  filters: EvaluationOverviewFilters,
): boolean {
  return (
    filters.vacancyIds.length > 0 ||
    filters.search.trim() !== "" ||
    filters.minScore !== DEFAULT_MIN ||
    filters.maxScore !== DEFAULT_MAX ||
    filters.testStatus !== null ||
    filters.axesWithData.length > 0 ||
    filters.axesMissing.length > 0 ||
    filters.provisionalOnly ||
    filters.rankingChange !== null
  )
}

/** Splits the server distribution into numeric bins plus the "none" (Sin datos) count. */
export function splitEvaluationDistribution(
  distribution: readonly EvaluationDashboardDistributionBucketDto[],
): EvaluationDistribution {
  const bins: { label: string; count: number }[] = []
  let noneCount = 0
  for (const bucket of distribution) {
    const label = (bucket.bucket ?? "").trim()
    if (label.toLowerCase() === "none") {
      noneCount += bucket.count
      continue
    }
    bins.push({ label, count: bucket.count })
  }
  return { bins, noneCount }
}

/** Aggregated highlight codes with counts > 0, in display order, unknown codes dropped. */
export function orderHighlightFindings(
  highlightCounts: Readonly<Record<string, number>>,
): EvaluationFindingCount[] {
  const resolved = new Map<EvaluationHighlightCode, number>()
  for (const [rawCode, count] of Object.entries(highlightCounts)) {
    const code = resolveHighlightCode(rawCode)
    if (!code || count <= 0) continue
    resolved.set(code, (resolved.get(code) ?? 0) + count)
  }
  return FINDING_ORDER.flatMap((code) => {
    const count = resolved.get(code) ?? 0
    return count > 0 ? [{ code, count }] : []
  })
}

/** Correlation strength band for cell coloring (matches guide thresholds). */
export function resolveCorrelationBand(
  r: number | null,
): "strong" | "moderate" | "weak" | "muted" {
  if (r === null || !Number.isFinite(r)) return "muted"
  const abs = Math.abs(r)
  if (abs >= 0.7) return "strong"
  if (abs >= 0.4) return "moderate"
  if (abs >= 0.2) return "weak"
  return "muted"
}

/** True when the correlation payload has enough samples / variables to render a matrix. */
export function hasCorrelationData(
  correlation: EvaluationDashboardCorrelationDto | null,
): correlation is EvaluationDashboardCorrelationDto {
  return (
    correlation !== null &&
    correlation.variables.length > 0 &&
    correlation.matrix.length > 0 &&
    correlation.sampleCount >= correlation.minSample
  )
}

export const OVERVIEW_VACANCY_PREVIEW_LIMIT = 8

export interface OverviewVacancyRankInput {
  candidateCount: number
  vacancyTitle: string
}

/** Vacancies that actually have data, highest candidate count first. */
export function rankOverviewVacancies<T extends OverviewVacancyRankInput>(
  vacancies: readonly T[],
  hasData: (vacancy: T) => boolean,
): T[] {
  return vacancies.filter(hasData).slice().sort((left, right) => {
    if (right.candidateCount !== left.candidateCount) {
      return right.candidateCount - left.candidateCount
    }
    return left.vacancyTitle.localeCompare(right.vacancyTitle, "es")
  })
}

/** Strongest off-diagonal correlation pair for the "Cómo leerlo" live sentence. */
export function findStrongestCorrelationPair(
  correlation: EvaluationDashboardCorrelationDto | null,
): EvaluationCorrelationStrongestPair | null {
  if (!hasCorrelationData(correlation)) return null
  let best: EvaluationCorrelationStrongestPair | null = null
  for (let i = 0; i < correlation.variables.length; i += 1) {
    for (let j = i + 1; j < correlation.variables.length; j += 1) {
      const value = correlation.matrix[i]?.[j]
      if (value == null || !Number.isFinite(value)) continue
      if (!best || Math.abs(value) > Math.abs(best.r)) {
        best = {
          rowLabel: correlation.variables[i]!.label,
          colLabel: correlation.variables[j]!.label,
          r: value,
        }
      }
    }
  }
  return best
}
