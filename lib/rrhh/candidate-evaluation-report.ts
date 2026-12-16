import type {
  EvaluationAxisKey,
  EvaluationDashboardDto,
  EvaluationDashboardPageDto,
  EvaluationDashboardVacancyAggregateDto,
} from "@/lib/api/recruiter-evaluation-dashboard"

/**
 * Wire contract for the candidate-evaluation report.
 * Axis keys match the backend (`tecnica`, `psicometrica`, `entrevista`).
 * Null means “no data”. Zero is a real score and must not be substituted for null.
 */

export const CANDIDATE_EVALUATION_AXES = [
  "cv",
  "tecnica",
  "psicometrica",
  "entrevista",
] as const

export type CandidateEvaluationAxisKey = (typeof CANDIDATE_EVALUATION_AXES)[number]

export const CANDIDATE_EVALUATION_SCORE_STATUSES = [
  "cv_only",
  "partial",
  "complete",
  "no_score",
] as const

export type CandidateEvaluationScoreStatus =
  (typeof CANDIDATE_EVALUATION_SCORE_STATUSES)[number]

export const SCORE_DISTRIBUTION_RANGES = [
  "0-10",
  "10-20",
  "20-30",
  "30-40",
  "40-50",
  "50-60",
  "60-70",
  "70-80",
  "80-90",
  "90-100",
] as const

export type CandidateEvaluationAxes = Record<
  CandidateEvaluationAxisKey,
  number | null
>

export interface CandidateEvaluationAxisAverage {
  value: number | null
  n: number
}

export type CandidateEvaluationAxisAverages = Record<
  CandidateEvaluationAxisKey,
  CandidateEvaluationAxisAverage
>

export interface CandidateEvaluationKpis {
  totalApplications: number
  uniqueCandidates: number
  avgCv: number | null
  avgCombined: number | null
  testsCompleted: number
  testsApproved: number
  pendingReview: number
  rankUp: number
  /** Applications omitted because they are test data. Zero when includeTest is true. */
  excludedTestApplications?: number
}

export interface CandidateEvaluationRankingRow {
  candidateId: string
  displayName: string | null
  /** True when the profile had no usable name and a fallback was used. */
  hasDisplayNameIssue?: boolean
  /** profile, cv, email or missing. */
  displayNameSource?: string
  emailLocalPart?: string | null
  possibleDuplicateOf: string | null
  rank: number
  rankTotal: number
  prevRank: number | null
  rankDelta: number | null
  scores: CandidateEvaluationAxes
  combined: number | null
  axesUsed: CandidateEvaluationAxisKey[]
  isPartial: boolean
  scoreStatus: CandidateEvaluationScoreStatus
}

export interface CandidateEvaluationUnrankedRow {
  candidateId: string
  displayName: string | null
  hasDisplayNameIssue?: boolean
  displayNameSource?: string
  emailLocalPart?: string | null
  unrankedReason: string
}

export interface CandidateEvaluationTestsStatus {
  assigned: number
  completed: number
  pending: number
  approved: number
  expired?: number
  ungraded?: number
}

export interface CandidateEvaluationVacancy {
  vacancyId: string
  title: string
  /**
   * Display label from the backend. Prefer this over `title` plus an id.
   * Empty when the payload does not send one.
   */
  vacancyLabel?: string
  /** True when the backend has no display name. The UI shows "Sin nombre". */
  hasDisplayNameIssue?: boolean
  code: string
  createdAt: string
  isTest: boolean
  axesExpected: CandidateEvaluationAxisKey[]
  avgByAxis: CandidateEvaluationAxisAverages
  ranking: CandidateEvaluationRankingRow[]
  unranked: CandidateEvaluationUnrankedRow[]
  testsStatus: CandidateEvaluationTestsStatus
}

export interface CandidateEvaluationScoreBucket {
  range: string
  count: number
}

export interface CandidateEvaluationEmptyVacancy {
  vacancyId: string
  vacancyLabel: string
}

export interface CandidateEvaluationFindings {
  withAdditionalEvaluations: number
  withoutTests: number
  testsCompleted: number
  unranked: number
  rankUp: number
  rankDown: number
  rankSame: number
}

export interface CandidateEvaluationReport {
  generatedAt: string
  kpis: CandidateEvaluationKpis
  axesRadar: CandidateEvaluationAxes
  vacancies: CandidateEvaluationVacancy[]
  emptyVacancies: CandidateEvaluationEmptyVacancy[]
  scoreDistribution: {
    source: "cv" | "combined"
    buckets: CandidateEvaluationScoreBucket[]
  }
  findings: CandidateEvaluationFindings
}

/** Screen model. `applicationIdByCandidate` exists only while the API is still the legacy page. */
export interface EvaluationOverviewModel {
  report: CandidateEvaluationReport
  legacyPage: EvaluationDashboardPageDto | null
  applicationIdByCandidate: Readonly<Record<string, string>>
}

const LEGACY_AXIS_TO_REPORT: Record<EvaluationAxisKey, CandidateEvaluationAxisKey> = {
  cv: "cv",
  technical: "tecnica",
  psychometric: "psicometrica",
  interview: "entrevista",
}

const SCORE_STATUS_SET: ReadonlySet<string> = new Set(
  CANDIDATE_EVALUATION_SCORE_STATUSES,
)

export function emptyCandidateEvaluationAxes(): CandidateEvaluationAxes {
  return { cv: null, tecnica: null, psicometrica: null, entrevista: null }
}

export function emptyCandidateEvaluationAverages(): CandidateEvaluationAxisAverages {
  return {
    cv: { value: null, n: 0 },
    tecnica: { value: null, n: 0 },
    psicometrica: { value: null, n: 0 },
    entrevista: { value: null, n: 0 },
  }
}

export function candidateSelectionKey(vacancyId: string, candidateId: string): string {
  return `${vacancyId}\u0001${candidateId}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function finiteOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const number = typeof value === "number" ? value : Number(value)
  return Number.isFinite(number) ? number : null
}

function finiteOrZero(value: unknown): number {
  const number = finiteOrNull(value)
  return number === null ? 0 : number
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback
}

function asNullableId(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

/** True when the payload is the new report, not the paginated legacy dashboard. */
export function isCandidateEvaluationReport(
  raw: unknown,
): raw is Record<string, unknown> {
  if (!isRecord(raw)) return false
  return (
    typeof raw.generatedAt === "string" &&
    isRecord(raw.kpis) &&
    isRecord(raw.axesRadar) &&
    Array.isArray(raw.vacancies) &&
    isRecord(raw.scoreDistribution) &&
    isRecord(raw.findings)
  )
}

function parseAxes(raw: unknown): CandidateEvaluationAxes {
  const source = isRecord(raw) ? raw : {}
  const axes = emptyCandidateEvaluationAxes()
  for (const key of CANDIDATE_EVALUATION_AXES) {
    axes[key] = finiteOrNull(source[key])
  }
  return axes
}

function parseAverages(raw: unknown): CandidateEvaluationAxisAverages {
  const source = isRecord(raw) ? raw : {}
  const averages = emptyCandidateEvaluationAverages()
  for (const key of CANDIDATE_EVALUATION_AXES) {
    const cell = source[key]
    if (!isRecord(cell)) continue
    averages[key] = {
      value: finiteOrNull(cell.value),
      n: Math.max(0, Math.round(finiteOrZero(cell.n))),
    }
  }
  return averages
}

function parseAxisList(raw: unknown): CandidateEvaluationAxisKey[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<CandidateEvaluationAxisKey>()
  for (const item of raw) {
    if (typeof item !== "string") continue
    if (!CANDIDATE_EVALUATION_AXES.includes(item as CandidateEvaluationAxisKey)) continue
    seen.add(item as CandidateEvaluationAxisKey)
  }
  return CANDIDATE_EVALUATION_AXES.filter((key) => seen.has(key))
}

function parseScoreStatus(
  raw: unknown,
  scores: CandidateEvaluationAxes,
  axesExpected: readonly CandidateEvaluationAxisKey[],
): CandidateEvaluationScoreStatus {
  if (raw === "none" || raw === "no_score") return "no_score"
  if (typeof raw === "string" && SCORE_STATUS_SET.has(raw)) {
    return raw as CandidateEvaluationScoreStatus
  }
  return deriveScoreStatus(scores, axesExpected)
}

export function axesUsedFromScores(
  scores: CandidateEvaluationAxes,
): CandidateEvaluationAxisKey[] {
  return CANDIDATE_EVALUATION_AXES.filter((key) => scores[key] !== null)
}

export function deriveScoreStatus(
  scores: CandidateEvaluationAxes,
  axesExpected: readonly CandidateEvaluationAxisKey[],
): CandidateEvaluationScoreStatus {
  const used = axesUsedFromScores(scores)
  if (used.length === 0) return "no_score"
  if (used.length === 1 && used[0] === "cv") return "cv_only"
  const expected = axesExpected.length > 0 ? axesExpected : CANDIDATE_EVALUATION_AXES
  const missingExpected = expected.some((key) => scores[key] === null)
  if (!missingExpected) return "complete"
  return "partial"
}

export function deriveIsPartial(
  scores: CandidateEvaluationAxes,
  axesExpected: readonly CandidateEvaluationAxisKey[],
): boolean {
  const used = axesUsedFromScores(scores)
  if (used.length === 0) return false
  const expected = axesExpected.length > 0 ? axesExpected : CANDIDATE_EVALUATION_AXES
  return expected.some((key) => scores[key] === null)
}

function visiblePersonName(value: unknown): string {
  return parseStoredName(value) ?? "Sin nombre"
}

function parseStoredName(value: unknown): string | null {
  if (typeof value !== "string") return null
  const name = value.trim()
  if (!name || looksLikeUuid(name)) return null
  return name
}

/** Name the screen prints. An email fallback stays the mailbox local part, not title case. */
export function candidateVisibleName(row: {
  displayName: string | null
  displayNameSource?: string
  emailLocalPart?: string | null
}): string {
  const local = row.emailLocalPart?.trim()
  if (row.displayNameSource === "email" && local) return local
  const name = row.displayName?.trim()
  if (name && name !== "Sin nombre") return name
  if (local) return local
  return "Sin nombre"
}

function parsePersonFields(raw: Record<string, unknown>): {
  displayName: string | null
  hasDisplayNameIssue: boolean
  displayNameSource: string
  emailLocalPart: string | null
} {
  const displayNameSource = asString(raw.displayNameSource).trim() || "profile"
  const emailLocalPart = parseStoredName(raw.emailLocalPart)
  const stored = parseStoredName(raw.displayName)
  if (displayNameSource === "email") {
    return {
      displayName: null,
      hasDisplayNameIssue: true,
      displayNameSource,
      emailLocalPart,
    }
  }
  return {
    displayName: stored,
    hasDisplayNameIssue: raw.hasDisplayNameIssue === true || stored === null,
    displayNameSource,
    emailLocalPart,
  }
}

function parseEmptyVacancies(raw: unknown): CandidateEvaluationEmptyVacancy[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((item) => {
    if (!isRecord(item)) return []
    const vacancyId = asString(item.vacancyId).trim()
    if (!vacancyId) return []
    return [{ vacancyId, vacancyLabel: asString(item.vacancyLabel).trim() }]
  })
}

function parseRankingRow(
  raw: unknown,
  axesExpected: readonly CandidateEvaluationAxisKey[],
): CandidateEvaluationRankingRow | null {
  if (!isRecord(raw)) return null
  const candidateId = asString(raw.candidateId).trim()
  if (!candidateId) return null
  const scores = parseAxes(raw.scores)
  const axesUsed = Array.isArray(raw.axesUsed)
    ? parseAxisList(raw.axesUsed)
    : axesUsedFromScores(scores)
  const rank = finiteOrNull(raw.rank)
  if (rank === null) return null
  return {
    candidateId,
    ...parsePersonFields(raw),
    possibleDuplicateOf: asNullableId(raw.possibleDuplicateOf),
    rank,
    rankTotal: Math.max(0, Math.round(finiteOrZero(raw.rankTotal))),
    prevRank: finiteOrNull(raw.prevRank),
    rankDelta: finiteOrNull(raw.rankDelta),
    scores,
    combined: finiteOrNull(raw.combined),
    axesUsed,
    isPartial: raw.isPartial === true,
    scoreStatus: parseScoreStatus(raw.scoreStatus, scores, axesExpected),
  }
}

function parseUnranked(raw: unknown): CandidateEvaluationUnrankedRow | null {
  if (!isRecord(raw)) return null
  const candidateId = asString(raw.candidateId).trim()
  if (!candidateId) return null
  return {
    candidateId,
    ...parsePersonFields(raw),
    unrankedReason: asString(raw.unrankedReason).trim() || "sin_puntaje",
  }
}

function parseTestsStatus(raw: unknown): CandidateEvaluationTestsStatus {
  const source = isRecord(raw) ? raw : {}
  return {
    assigned: Math.max(0, Math.round(finiteOrZero(source.assigned))),
    completed: Math.max(0, Math.round(finiteOrZero(source.completed))),
    pending: Math.max(0, Math.round(finiteOrZero(source.pending))),
    approved: Math.max(0, Math.round(finiteOrZero(source.approved))),
    expired: Math.max(0, Math.round(finiteOrZero(source.expired))),
    ungraded: Math.max(0, Math.round(finiteOrZero(source.ungraded))),
  }
}

function parseVacancy(raw: unknown): CandidateEvaluationVacancy | null {
  if (!isRecord(raw)) return null
  const vacancyId = asString(raw.vacancyId).trim()
  if (!vacancyId) return null
  const axesExpected = parseAxisList(raw.axesExpected)
  const ranking = Array.isArray(raw.ranking)
    ? raw.ranking.flatMap((row) => {
        const parsed = parseRankingRow(row, axesExpected)
        return parsed ? [parsed] : []
      })
    : []
  const unranked = Array.isArray(raw.unranked)
    ? raw.unranked.flatMap((row) => {
        const parsed = parseUnranked(row)
        return parsed ? [parsed] : []
      })
    : []
  return {
    vacancyId,
    title: asString(raw.title).trim(),
    vacancyLabel: asString(raw.vacancyLabel).trim(),
    hasDisplayNameIssue: raw.hasDisplayNameIssue === true,
    code: asString(raw.code),
    createdAt: asString(raw.createdAt),
    isTest: raw.isTest === true,
    axesExpected,
    avgByAxis: parseAverages(raw.avgByAxis),
    ranking,
    unranked,
    testsStatus: parseTestsStatus(raw.testsStatus),
  }
}

function parseDistributionSource(raw: unknown): "cv" | "combined" {
  return raw === "cv" ? "cv" : "combined"
}

export function parseCandidateEvaluationReport(raw: unknown): CandidateEvaluationReport {
  if (!isCandidateEvaluationReport(raw)) {
    throw new Error("El payload no cumple el contrato de evaluación de candidatos.")
  }
  const kpis = raw.kpis as Record<string, unknown>
  const findings = raw.findings as Record<string, unknown>
  const distribution = raw.scoreDistribution as Record<string, unknown>
  const buckets = Array.isArray(distribution.buckets) ? distribution.buckets : []
  return {
    generatedAt: raw.generatedAt as string,
    kpis: {
      totalApplications: Math.max(0, Math.round(finiteOrZero(kpis.totalApplications))),
      uniqueCandidates: Math.max(0, Math.round(finiteOrZero(kpis.uniqueCandidates))),
      avgCv: finiteOrNull(kpis.avgCv),
      avgCombined: finiteOrNull(kpis.avgCombined),
      testsCompleted: Math.max(0, Math.round(finiteOrZero(kpis.testsCompleted))),
      testsApproved: Math.max(0, Math.round(finiteOrZero(kpis.testsApproved))),
      pendingReview: Math.max(0, Math.round(finiteOrZero(kpis.pendingReview))),
      rankUp: Math.max(0, Math.round(finiteOrZero(kpis.rankUp))),
      excludedTestApplications: Math.max(
        0,
        Math.round(finiteOrZero(kpis.excludedTestApplications)),
      ),
    },
    axesRadar: parseAxes(raw.axesRadar),
    vacancies: (raw.vacancies as unknown[]).flatMap((vacancy) => {
      const parsed = parseVacancy(vacancy)
      return parsed ? [parsed] : []
    }),
    emptyVacancies: parseEmptyVacancies(raw.emptyVacancies),
    scoreDistribution: {
      source: parseDistributionSource(distribution.source),
      buckets: buckets.flatMap((bucket) => {
        if (!isRecord(bucket)) return []
        const range = asString(bucket.range).trim()
        if (!range) return []
        return [{ range, count: Math.max(0, Math.round(finiteOrZero(bucket.count))) }]
      }),
    },
    findings: {
      withAdditionalEvaluations: Math.max(
        0,
        Math.round(
          finiteOrZero(findings.withAdditionalEvaluations ?? findings.withTests),
        ),
      ),
      withoutTests: Math.max(0, Math.round(finiteOrZero(findings.withoutTests))),
      testsCompleted: Math.max(
        0,
        Math.round(
          finiteOrZero(
            "testsCompleted" in findings ? findings.testsCompleted : kpis.testsCompleted,
          ),
        ),
      ),
      unranked: Math.max(0, Math.round(finiteOrZero(findings.unranked))),
      rankUp: Math.max(0, Math.round(finiteOrZero(findings.rankUp))),
      rankDown: Math.max(0, Math.round(finiteOrZero(findings.rankDown))),
      rankSame: Math.max(0, Math.round(finiteOrZero(findings.rankSame))),
    },
  }
}

export function modelFromReport(report: CandidateEvaluationReport): EvaluationOverviewModel {
  return {
    report,
    legacyPage: null,
    applicationIdByCandidate: {},
  }
}

export function formatReportDate(iso: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso.trim())
  return match?.[1] ?? ""
}

const VACANCY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function looksLikeUuid(value: string): boolean {
  return VACANCY_UUID_RE.test(value.trim())
}

/** Code or date shown only when another vacancy shares the same title. Never an id. */
export function vacancyTitleNote(
  vacancy: Pick<CandidateEvaluationVacancy, "vacancyId" | "title" | "code" | "createdAt">,
  vacancies: readonly Pick<
    CandidateEvaluationVacancy,
    "vacancyId" | "title" | "code" | "createdAt"
  >[],
): string | null {
  const title = vacancy.title.trim()
  const twins = vacancies.filter((item) => item.title.trim() === title)
  if (twins.length < 2) return null
  const code = vacancy.code.trim()
  const date = formatReportDate(vacancy.createdAt)
  const sameCode = Boolean(code) && twins.filter((item) => item.code.trim() === code).length > 1
  if (code && !sameCode && !looksLikeUuid(code)) return code
  if (code && date && !looksLikeUuid(code)) return `${code} · ${date}`
  if (date) return date
  return null
}

export interface VacancyHeadingText {
  text: string
  muted: boolean
}

/**
 * Label shown for a vacancy. `vacancyLabel` wins. A missing name, or a title
 * that is only the id, becomes the caller-supplied unnamed label.
 */
export function vacancyHeadingText(
  vacancy: Pick<
    CandidateEvaluationVacancy,
    "vacancyId" | "title" | "code" | "createdAt" | "vacancyLabel" | "hasDisplayNameIssue"
  >,
  vacancies: readonly Pick<
    CandidateEvaluationVacancy,
    "vacancyId" | "title" | "code" | "createdAt" | "vacancyLabel" | "hasDisplayNameIssue"
  >[],
  unnamedLabel: string,
): VacancyHeadingText {
  if (vacancy.hasDisplayNameIssue) return { text: unnamedLabel, muted: true }
  const label = vacancy.vacancyLabel?.trim() ?? ""
  if (label && !looksLikeUuid(label)) return { text: label, muted: false }
  const title = vacancy.title.trim()
  if (!title || title === vacancy.vacancyId.trim() || looksLikeUuid(title)) {
    return { text: unnamedLabel, muted: true }
  }
  const note = vacancyTitleNote(vacancy, vacancies)
  return { text: note ? `${title} · ${note}` : title, muted: false }
}

export function formatRankDeltaText(delta: number | null): string | null {
  if (delta === null || !Number.isFinite(delta)) return null
  if (delta > 0) return `▲${delta}`
  if (delta < 0) return `▼${Math.abs(delta)}`
  return "="
}

export type RankDeltaDirection = "up" | "down" | "same" | "unknown"

export function rankDeltaDirection(delta: number | null): RankDeltaDirection {
  if (delta === null || !Number.isFinite(delta)) return "unknown"
  if (delta > 0) return "up"
  if (delta < 0) return "down"
  return "same"
}

export interface RadarAxisPoint {
  key: CandidateEvaluationAxisKey
  average: number | null
  candidate: number | null
}

export interface RadarSeriesModel {
  points: RadarAxisPoint[]
  drawAverage: boolean
  drawCandidate: boolean
  isEmpty: boolean
}

/**
 * Drops axes that are null. A series is drawn only when it has at least three
 * numeric axes. Null is never coerced to 0.
 */
export function buildRadarSeries(
  average: CandidateEvaluationAxes,
  candidate: CandidateEvaluationAxes | null,
): RadarSeriesModel {
  const averageCount = CANDIDATE_EVALUATION_AXES.filter(
    (key) => average[key] !== null,
  ).length
  const candidateCount = candidate
    ? CANDIDATE_EVALUATION_AXES.filter((key) => candidate[key] !== null).length
    : 0
  const drawAverage = averageCount >= 3
  const drawCandidate = candidateCount >= 3
  if (!drawAverage && !drawCandidate) {
    return { points: [], drawAverage: false, drawCandidate: false, isEmpty: true }
  }
  const points = CANDIDATE_EVALUATION_AXES.flatMap((key) => {
    const averageValue = drawAverage ? average[key] : null
    const candidateValue = drawCandidate && candidate ? candidate[key] : null
    if (averageValue === null && candidateValue === null) return []
    return [{ key, average: averageValue, candidate: candidateValue }]
  })
  return {
    points,
    drawAverage,
    drawCandidate,
    isEmpty: points.length < 3,
  }
}

export function canonicalScoreRange(raw: string): string | null {
  const cleaned = raw.trim().replace("–", "-").replace(/\s+/g, "")
  const match = /^(\d+)-(\d+)$/.exec(cleaned)
  if (!match) return null
  const start = Number(match[1])
  const end = Number(match[2])
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  if (start % 10 !== 0 || end - start !== 10 || start < 0 || end > 100) return null
  return `${start}-${end}`
}

/** Always 10 buckets. Missing ranges stay at 0. Unknown labels are ignored. */
export function normalizeScoreBuckets(
  buckets: readonly { range: string; count: number }[],
): CandidateEvaluationScoreBucket[] {
  const counts = new Map<string, number>()
  for (const bucket of buckets) {
    const range = canonicalScoreRange(bucket.range)
    if (!range) continue
    counts.set(range, (counts.get(range) ?? 0) + Math.max(0, bucket.count))
  }
  return SCORE_DISTRIBUTION_RANGES.map((range) => ({
    range,
    count: counts.get(range) ?? 0,
  }))
}

export function scoreDistributionTotal(
  buckets: readonly { count: number }[],
): number {
  return buckets.reduce((sum, bucket) => sum + Math.max(0, bucket.count), 0)
}

export function scoreDistributionHasData(
  buckets: readonly { count: number }[],
): boolean {
  return buckets.some((bucket) => bucket.count > 0)
}

export function scoreDistributionYMax(buckets: readonly { count: number }[]): number {
  return Math.max(1, ...buckets.map((bucket) => Math.max(0, bucket.count)))
}

/** Sample size shown next to the KPI averages. Sums per-vacancy n; it is not a new field. */
export function averageSampleSize(
  report: CandidateEvaluationReport,
  kind: "cv" | "combined",
): number {
  if (kind === "cv") {
    return report.vacancies.reduce((sum, vacancy) => sum + vacancy.avgByAxis.cv.n, 0)
  }
  return report.vacancies.reduce(
    (sum, vacancy) =>
      sum + vacancy.ranking.filter((row) => row.combined !== null).length,
    0,
  )
}

export function sortCandidateRankingRows<T extends CandidateEvaluationRankingRow>(
  rows: readonly T[],
  sortBy: string,
  sortDir: "asc" | "desc",
): T[] {
  const dir = sortDir === "desc" ? -1 : 1
  const valueFor = (row: T): number | string | null => {
    if (sortBy === "name") return candidateVisibleName(row)
    if (sortBy === "overall") return row.combined
    if (sortBy === "cv") return row.scores.cv
    if (sortBy === "technical") return row.scores.tecnica
    if (sortBy === "psychometric") return row.scores.psicometrica
    if (sortBy === "interview") return row.scores.entrevista
    if (sortBy === "vacancy") return row.rank
    return row.rank
  }
  return rows.slice().sort((left, right) => {
    const a = valueFor(left)
    const b = valueFor(right)
    if (typeof a === "string" || typeof b === "string") {
      return String(a ?? "").localeCompare(String(b ?? ""), "es") * dir
    }
    const aNull = a === null
    const bNull = b === null
    if (aNull && bNull) return 0
    if (aNull) return 1
    if (bNull) return -1
    return ((a as number) - (b as number)) * dir
  })
}

export function chunkItems<T>(items: readonly T[], size: number): T[][] {
  if (items.length === 0 || size < 1) return []
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

export const EVALUATION_PDF_RANKING_CHUNK = 8

function legacyScores(item: EvaluationDashboardDto): CandidateEvaluationAxes {
  const scores = emptyCandidateEvaluationAxes()
  for (const axis of item.axes ?? []) {
    const key = LEGACY_AXIS_TO_REPORT[axis.key]
    if (!key) continue
    scores[key] =
      axis.percent !== null && Number.isFinite(axis.percent) ? axis.percent : null
  }
  return scores
}

function legacyExpectedAxes(
  aggregate: EvaluationDashboardVacancyAggregateDto | undefined,
  items: readonly EvaluationDashboardDto[],
): CandidateEvaluationAxisKey[] {
  const keys = new Set<CandidateEvaluationAxisKey>()
  for (const axis of aggregate?.axes ?? []) {
    const key = LEGACY_AXIS_TO_REPORT[axis.key]
    if (key) keys.add(key)
  }
  for (const item of items) {
    for (const axis of item.axes ?? []) {
      const key = LEGACY_AXIS_TO_REPORT[axis.key]
      if (key) keys.add(key)
    }
  }
  const ordered = CANDIDATE_EVALUATION_AXES.filter((key) => keys.has(key))
  return ordered.length > 0 ? ordered : [...CANDIDATE_EVALUATION_AXES]
}

function legacyAverages(
  aggregate: EvaluationDashboardVacancyAggregateDto | undefined,
): CandidateEvaluationAxisAverages {
  const averages = emptyCandidateEvaluationAverages()
  for (const axis of aggregate?.axes ?? []) {
    const key = LEGACY_AXIS_TO_REPORT[axis.key]
    if (!key) continue
    averages[key] = {
      value:
        axis.avgPercent !== null && Number.isFinite(axis.avgPercent)
          ? axis.avgPercent
          : null,
      n: Math.max(0, Math.round(axis.sampleCount ?? 0)),
    }
  }
  return averages
}

function testsFromLegacyItems(
  items: readonly EvaluationDashboardDto[],
): CandidateEvaluationTestsStatus {
  let assigned = 0
  let completed = 0
  let pending = 0
  let approved = 0
  for (const item of items) {
    for (const test of item.tests ?? []) {
      assigned += 1
      const status = test.status.toLowerCase()
      if (status === "completed") completed += 1
      else if (status === "pending" || status === "inprogress") pending += 1
      if (test.passed === true) approved += 1
    }
  }
  return { assigned, completed, pending, approved }
}

function testsFromStatusMap(
  record: Record<string, number> | undefined,
): CandidateEvaluationTestsStatus {
  let assigned = 0
  let completed = 0
  let pending = 0
  let approved = 0
  for (const [rawKey, value] of Object.entries(record ?? {})) {
    const count = Number.isFinite(value) ? value : 0
    const key = rawKey.toLowerCase().replace(/[^a-z]/g, "")
    assigned += count
    if (key === "completed") completed += count
    else if (key === "pending" || key === "inprogress") pending += count
    else if (key === "passed" || key === "approved") approved += count
  }
  return {
    assigned: Math.round(assigned),
    completed: Math.round(completed),
    pending: Math.round(pending),
    approved: Math.round(approved),
  }
}

/**
 * Maps the legacy paginated dashboard onto the report contract.
 * Fields the legacy payload does not have (vacancy code, duplicate hint) stay empty
 * rather than being invented. Rank delta uses `positionChange` when it is numeric.
 */
export function adaptLegacyEvaluationDashboardPage(
  page: EvaluationDashboardPageDto,
): EvaluationOverviewModel {
  const applicationIdByCandidate: Record<string, string> = {}
  const itemsByVacancy = new Map<string, EvaluationDashboardDto[]>()
  for (const item of page.items) {
    const list = itemsByVacancy.get(item.vacancyId) ?? []
    list.push(item)
    itemsByVacancy.set(item.vacancyId, list)
  }
  const aggregateById = new Map(
    page.aggregates.byVacancy.map((vacancy) => [vacancy.vacancyId, vacancy]),
  )
  const orderedIds: string[] = []
  for (const vacancy of page.aggregates.byVacancy) {
    if (!orderedIds.includes(vacancy.vacancyId)) orderedIds.push(vacancy.vacancyId)
  }
  for (const vacancyId of itemsByVacancy.keys()) {
    if (!orderedIds.includes(vacancyId)) orderedIds.push(vacancyId)
  }

  const vacancies: CandidateEvaluationVacancy[] = orderedIds.map((vacancyId) => {
    const items = itemsByVacancy.get(vacancyId) ?? []
    const aggregate = aggregateById.get(vacancyId)
    const axesExpected = legacyExpectedAxes(aggregate, items)
    const usedCandidateIds = new Set<string>()
    const ranking: CandidateEvaluationRankingRow[] = []
    const unranked: CandidateEvaluationUnrankedRow[] = []
    const title =
      aggregate?.vacancyTitle ||
      items.find((item) => item.vacancyTitle)?.vacancyTitle ||
      vacancyId

    for (const item of items) {
      let candidateId = item.candidateProfileId?.trim() || item.applicationId
      if (usedCandidateIds.has(candidateId)) candidateId = item.applicationId
      usedCandidateIds.add(candidateId)
      applicationIdByCandidate[candidateSelectionKey(vacancyId, candidateId)] =
        item.applicationId

      const scores = legacyScores(item)
      const combined =
        item.overallPercent !== null && Number.isFinite(item.overallPercent)
          ? item.overallPercent
          : null
      const rank = item.ranking?.finalPosition
      if (rank === null || rank === undefined || !Number.isFinite(rank)) {
        unranked.push({
          candidateId,
          displayName: visiblePersonName(item.candidateName),
          unrankedReason: scores.cv === null ? "cv_sin_procesar" : "sin_puntaje",
        })
        continue
      }
      const axesUsed = axesUsedFromScores(scores)
      ranking.push({
        candidateId,
        displayName: visiblePersonName(item.candidateName),
        possibleDuplicateOf: null,
        rank,
        rankTotal: Math.max(
          ranking.length,
          item.ranking.finalRankedCount ?? 0,
        ),
        prevRank:
          item.ranking.initialPosition !== null &&
          Number.isFinite(item.ranking.initialPosition)
            ? item.ranking.initialPosition
            : null,
        rankDelta:
          item.ranking.positionChange !== null &&
          Number.isFinite(item.ranking.positionChange)
            ? item.ranking.positionChange
            : null,
        scores,
        combined,
        axesUsed,
        isPartial: deriveIsPartial(scores, axesExpected),
        scoreStatus: deriveScoreStatus(scores, axesExpected),
      })
    }

    const rankTotal = ranking.reduce(
      (max, row) => Math.max(max, row.rankTotal, ranking.length),
      ranking.length,
    )
    for (const row of ranking) row.rankTotal = rankTotal

    return {
      vacancyId,
      title,
      code: "",
      createdAt: "",
      isTest: false,
      axesExpected,
      avgByAxis: legacyAverages(aggregate),
      ranking,
      unranked,
      testsStatus:
        items.length > 0
          ? testsFromLegacyItems(items)
          : testsFromStatusMap(aggregate?.testsByStatus),
    }
  })

  const axesRadar = emptyCandidateEvaluationAxes()
  for (const axis of page.aggregates.axisAverages ?? []) {
    const key = LEGACY_AXIS_TO_REPORT[axis.key]
    if (!key) continue
    axesRadar[key] =
      axis.averagePercent !== null && Number.isFinite(axis.averagePercent)
        ? axis.averagePercent
        : null
  }
  const cvAverage = page.aggregates.axisAverages?.find((axis) => axis.key === "cv")

  const profileIds = new Set(
    page.items.map((item) => item.candidateProfileId?.trim() || item.applicationId),
  )
  const completeItems = page.items.length >= page.totalCount && page.totalCount > 0
  const testsWith = page.items.filter((item) => (item.tests?.length ?? 0) > 0).length
  const testsWithout = page.items.filter((item) => (item.tests?.length ?? 0) === 0).length
  const highlightNoTests = page.aggregates.highlightCounts?.no_tests

  const report: CandidateEvaluationReport = {
    generatedAt: page.generatedAtUtc,
    kpis: {
      totalApplications: page.totalCount,
      uniqueCandidates: completeItems ? profileIds.size : profileIds.size || page.totalCount,
      avgCv:
        cvAverage && cvAverage.averagePercent !== null && Number.isFinite(cvAverage.averagePercent)
          ? cvAverage.averagePercent
          : null,
      avgCombined:
        page.aggregates.overallAveragePercent !== null &&
        Number.isFinite(page.aggregates.overallAveragePercent)
          ? page.aggregates.overallAveragePercent
          : null,
      testsCompleted: page.aggregates.tests?.completed ?? 0,
      testsApproved: page.aggregates.tests?.passed ?? 0,
      pendingReview: page.aggregates.tests?.pendingReview ?? 0,
      rankUp: page.aggregates.rankingChange?.improved ?? 0,
    },
    axesRadar,
    vacancies,
    emptyVacancies: [],
    scoreDistribution: {
      source: "combined",
      buckets: (page.aggregates.distribution ?? []).map((bucket) => ({
        range: bucket.bucket,
        count: bucket.count,
      })),
    },
    findings: {
      withAdditionalEvaluations: completeItems
        ? testsWith
        : Math.max(0, page.totalCount - (highlightNoTests ?? testsWithout)),
      withoutTests: highlightNoTests ?? testsWithout,
      testsCompleted: page.aggregates.tests?.completed ?? 0,
      unranked: page.aggregates.rankingChange?.unranked ?? 0,
      rankUp: page.aggregates.rankingChange?.improved ?? 0,
      rankDown: page.aggregates.rankingChange?.declined ?? 0,
      rankSame: page.aggregates.rankingChange?.unchanged ?? 0,
    },
  }

  return {
    report,
    legacyPage: page,
    applicationIdByCandidate,
  }
}

const FIXTURE_FIRST_NAMES = [
  "Claudia",
  "Ana María",
  "José Luis",
  "María del Carmen",
  "Andrés",
  "Lucía",
  "Diego",
  "Sofía",
  "Mateo",
  "Valentina",
] as const

const FIXTURE_LAST_NAMES = [
  "Figueroa",
  "López García",
  "Hernández",
  "Guadalupe Hernández-López de la Cuesta",
  "Ramírez",
  "Torres",
  "Navarro",
  "Castillo",
  "Morales",
  "Vega",
] as const

function fixtureScore(
  vacancyIndex: number,
  localIndex: number,
  axis: CandidateEvaluationAxisKey,
): number | null {
  const pattern = localIndex % 11
  if (pattern === 0) return null
  if (vacancyIndex === 1 && axis === "entrevista" && localIndex !== 6) return null
  if (pattern === 8) {
    return axis === "cv" ? 0 : null
  }
  if (pattern === 1) {
    return axis === "cv" ? 40 + (localIndex % 50) : null
  }
  if (pattern === 2) {
    if (axis === "psicometrica" || axis === "entrevista") return null
    return axis === "cv" ? 55 : 63
  }
  const axisIndex = CANDIDATE_EVALUATION_AXES.indexOf(axis)
  if (pattern === 3 && axis === "cv") return 0
  return (localIndex * 17 + vacancyIndex * 5 + axisIndex * 13) % 101
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const total = values.reduce((sum, value) => sum + value, 0)
  return Math.round((total / values.length) * 10) / 10
}

/**
 * Deterministic report used to build the UI and the PDF while the endpoint
 * still returns the legacy page. Numbers are derived from the generated rows.
 */
export function buildCandidateEvaluationReportFixture(options?: {
  applicationCount?: number
  vacancyCount?: number
  generatedAt?: string
}): CandidateEvaluationReport {
  const applicationCount = Math.max(1, options?.applicationCount ?? 180)
  const vacancyCount = Math.max(1, options?.vacancyCount ?? 10)
  const base = Math.floor(applicationCount / vacancyCount)
  const extra = applicationCount % vacancyCount
  const vacancies: CandidateEvaluationVacancy[] = []
  let sharedCandidatePlaced = false

  for (let vacancyIndex = 0; vacancyIndex < vacancyCount; vacancyIndex += 1) {
    const count = base + (vacancyIndex < extra ? 1 : 0)
    const duplicateTitle = vacancyIndex === 0 || vacancyIndex === 3
    const title = duplicateTitle
      ? "Desarrollador Java"
      : `Coordinación de operaciones ${vacancyIndex + 1}`
    const axesExpected: CandidateEvaluationAxisKey[] =
      vacancyIndex % 3 === 0
        ? ["cv", "tecnica"]
        : [...CANDIDATE_EVALUATION_AXES]
    const ranking: CandidateEvaluationRankingRow[] = []
    const unranked: CandidateEvaluationUnrankedRow[] = []

    for (let localIndex = 0; localIndex < count; localIndex += 1) {
      const scores = emptyCandidateEvaluationAxes()
      for (const axis of CANDIDATE_EVALUATION_AXES) {
        scores[axis] = fixtureScore(vacancyIndex, localIndex, axis)
      }
      let candidateId = `cand-${vacancyIndex}-${localIndex}`
      if (!sharedCandidatePlaced && vacancyIndex === 0 && localIndex === 4) {
        candidateId = "cand-shared"
        sharedCandidatePlaced = true
      } else if (vacancyIndex === 1 && localIndex === 4) {
        candidateId = "cand-shared"
      }
      const longName =
        localIndex === 2
          ? "María del Carmen Guadalupe Hernández-López de la Cuesta y Montesinos"
          : `${FIXTURE_FIRST_NAMES[localIndex % FIXTURE_FIRST_NAMES.length]} ${FIXTURE_LAST_NAMES[(localIndex + vacancyIndex) % FIXTURE_LAST_NAMES.length]}`
      const unnamedPerson = vacancyIndex === 0 && localIndex === 6
      const displayName = unnamedPerson ? "Sin nombre" : longName
      if (localIndex % 11 === 0) {
        unranked.push({
          candidateId,
          displayName,
          unrankedReason: "cv_sin_procesar",
        })
        continue
      }
      const used = axesUsedFromScores(scores)
      const numeric = used.map((key) => scores[key] as number)
      ranking.push({
        candidateId,
        displayName,
        hasDisplayNameIssue: unnamedPerson,
        displayNameSource: unnamedPerson ? "email" : undefined,
        emailLocalPart: unnamedPerson ? "nelson" : undefined,
        possibleDuplicateOf:
          vacancyIndex === 2 && localIndex === 5 ? "cand-shared" : null,
        rank: 0,
        rankTotal: 0,
        prevRank: null,
        rankDelta: null,
        scores,
        combined: mean(numeric),
        axesUsed: used,
        isPartial: deriveIsPartial(scores, axesExpected),
        scoreStatus: deriveScoreStatus(scores, axesExpected),
      })
    }

    ranking.sort((left, right) => (right.combined ?? -1) - (left.combined ?? -1))
    ranking.forEach((row, index) => {
      const rank = index + 1
      let delta = (index % 5) - 2
      let prev = rank + delta
      if (prev < 1) {
        prev = rank
        delta = 0
      }
      row.rank = rank
      row.rankTotal = ranking.length
      row.prevRank = prev
      row.rankDelta = delta
    })

    const avgByAxis = emptyCandidateEvaluationAverages()
    for (const axis of CANDIDATE_EVALUATION_AXES) {
      const values = ranking.flatMap((row) => {
        const value = row.scores[axis]
        return value === null ? [] : [value]
      })
      avgByAxis[axis] = { value: mean(values), n: values.length }
    }

    const approved = ranking.filter(
      (row) => row.combined !== null && row.combined >= 70 && !row.isPartial,
    ).length

    const code = `VAC-${String(vacancyIndex + 1).padStart(2, "0")}`
    const unnamed = vacancyIndex === vacancyCount - 1
    vacancies.push({
      vacancyId: `vac-${vacancyIndex + 1}`,
      title,
      vacancyLabel: unnamed ? "" : duplicateTitle ? `${title} · ${code}` : title,
      hasDisplayNameIssue: unnamed,
      code,
      createdAt: `2026-0${(vacancyIndex % 9) + 1}-15T15:00:00.000Z`,
      isTest: vacancyIndex === vacancyCount - 1,
      axesExpected,
      avgByAxis,
      ranking,
      unranked,
      testsStatus: {
        assigned: ranking.length + unranked.length,
        completed: ranking.length,
        pending: unranked.length,
        approved,
      },
    })
  }

  const ranked = vacancies.flatMap((vacancy) => vacancy.ranking)
  const unrankedCount = vacancies.reduce(
    (sum, vacancy) => sum + vacancy.unranked.length,
    0,
  )
  const axesRadar = emptyCandidateEvaluationAxes()
  for (const axis of CANDIDATE_EVALUATION_AXES) {
    const values = ranked.flatMap((row) => {
      const value = row.scores[axis]
      return value === null ? [] : [value]
    })
    axesRadar[axis] = mean(values)
  }
  const combinedValues = ranked.flatMap((row) =>
    row.combined === null ? [] : [row.combined],
  )
  const buckets = normalizeScoreBuckets(
    combinedValues.map((value) => {
      const start = Math.min(90, Math.floor(value / 10) * 10)
      return { range: `${start}-${start + 10}`, count: 1 }
    }),
  )
  const distinctCandidates = new Set(
    vacancies.flatMap((vacancy) => [
      ...vacancy.ranking.map((row) => row.candidateId),
      ...vacancy.unranked.map((row) => row.candidateId),
    ]),
  )

  return {
    generatedAt: options?.generatedAt ?? "2026-12-15T15:00:00.000Z",
    kpis: {
      totalApplications: applicationCount,
      uniqueCandidates: distinctCandidates.size,
      avgCv: axesRadar.cv,
      avgCombined: mean(combinedValues),
      testsCompleted: vacancies.reduce(
        (sum, vacancy) => sum + vacancy.testsStatus.completed,
        0,
      ),
      testsApproved: vacancies.reduce(
        (sum, vacancy) => sum + vacancy.testsStatus.approved,
        0,
      ),
      pendingReview: vacancies.reduce(
        (sum, vacancy) => sum + vacancy.testsStatus.pending,
        0,
      ),
      rankUp: ranked.filter((row) => (row.rankDelta ?? 0) > 0).length,
    },
    axesRadar,
    vacancies,
    scoreDistribution: { source: "combined", buckets },
    findings: {
      withAdditionalEvaluations: ranked.length,
      withoutTests: unrankedCount,
      testsCompleted: vacancies.reduce(
        (sum, vacancy) => sum + vacancy.testsStatus.completed,
        0,
      ),
      unranked: unrankedCount,
      rankUp: ranked.filter((row) => (row.rankDelta ?? 0) > 0).length,
      rankDown: ranked.filter((row) => (row.rankDelta ?? 0) < 0).length,
      rankSame: ranked.filter((row) => row.rankDelta === 0).length,
    },
    emptyVacancies: [
      { vacancyId: "empty-react", vacancyLabel: "React Engineer" },
      { vacancyId: "empty-support", vacancyLabel: "Analista de soporte" },
    ],
  }
}
