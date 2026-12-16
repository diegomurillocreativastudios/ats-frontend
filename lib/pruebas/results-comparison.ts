import type {
  ComparisonOrderBy,
  ResultsComparisonItem,
} from "@/lib/api/recruiter-assessments-results"
import type { AssessmentLinkRow } from "@/lib/api/recruiter-assessments-links"

export const TOP_QUICK_OPTIONS = [10, 20, 50] as const
export const DEFAULT_TOP = 10
export const DEFAULT_ORDER_BY: ComparisonOrderBy = "score_desc"

/** Fixed height per bar so large selections scroll inside the chart. */
export const CHART_BAR_HEIGHT = 40
export const CHART_AXIS_HEIGHT = 36
export const CHART_MAX_VISIBLE_HEIGHT = 440

export type ComparisonSortKey =
  | "candidateName"
  | "bestScorePercent"
  | "rawScore"
  | "attempts"
  | "versionNumber"
  | "bestSubmittedAt"
  | "status"

export type SortDirection = "asc" | "desc"

export interface VacancyOption {
  id: string
  title: string
}

export interface VersionOption {
  id: string
  versionNumber: number
  active: boolean
}

/** Unique vacancies among the links of one test, alphabetical. */
export function vacancyOptionsFromLinks(
  links: readonly AssessmentLinkRow[],
): VacancyOption[] {
  const seen = new Map<string, string>()
  for (const link of links) {
    if (!seen.has(link.vacancyId)) seen.set(link.vacancyId, link.vacancyTitle)
  }
  return [...seen.entries()]
    .map(([id, title]) => ({ id, title }))
    .sort((a, b) => a.title.localeCompare(b.title))
}

/** Versions linked to a vacancy, newest first (the first one is the default). */
export function versionOptionsForVacancy(
  links: readonly AssessmentLinkRow[],
  vacancyId: string | null,
): VersionOption[] {
  if (!vacancyId) return []
  const byVersion = new Map<string, VersionOption>()
  for (const link of links) {
    if (link.vacancyId !== vacancyId) continue
    byVersion.set(link.testVersionId, {
      id: link.testVersionId,
      versionNumber: link.versionNumber,
      active: link.active,
    })
  }
  return [...byVersion.values()].sort(
    (a, b) => b.versionNumber - a.versionNumber,
  )
}

export function chartHeightForBars(count: number): number {
  return Math.max(1, count) * CHART_BAR_HEIGHT + CHART_AXIS_HEIGHT
}

function compareNullable<T>(
  a: T | null,
  b: T | null,
  compare: (x: T, y: T) => number,
): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  return compare(a, b)
}

/** Table-only sorting; the chart keeps the order the backend returned. */
export function sortComparisonItems(
  items: readonly ResultsComparisonItem[],
  key: ComparisonSortKey,
  direction: SortDirection,
): ResultsComparisonItem[] {
  const factor = direction === "asc" ? 1 : -1
  const sorted = [...items].sort((a, b) => {
    switch (key) {
      case "candidateName":
        return a.candidateName.localeCompare(b.candidateName)
      case "bestScorePercent":
        return a.bestScorePercent - b.bestScorePercent
      case "rawScore":
        return a.rawScore - b.rawScore
      case "attempts":
        return a.attempts - b.attempts
      case "versionNumber":
        return a.versionNumber - b.versionNumber
      case "status":
        return Number(a.provisional) - Number(b.provisional)
      case "bestSubmittedAt":
        return compareNullable(
          a.bestSubmittedAt,
          b.bestSubmittedAt,
          (x, y) => Date.parse(x) - Date.parse(y),
        )
    }
  })
  // Nulls stay last regardless of direction; the rest flips.
  if (key === "bestSubmittedAt") {
    const withDate = sorted.filter((i) => i.bestSubmittedAt != null)
    const withoutDate = sorted.filter((i) => i.bestSubmittedAt == null)
    return [
      ...(factor === 1 ? withDate : withDate.reverse()),
      ...withoutDate,
    ]
  }
  return factor === 1 ? sorted : sorted.reverse()
}

export function paginateComparisonItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): T[] {
  const start = (Math.max(1, page) - 1) * pageSize
  return items.slice(start, start + pageSize)
}

/** Parses the free "top N" input; returns null when it is not a valid N >= 1. */
export function parseTopValue(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= 1 ? value : null
}

/** Normalised 0-1 fraction from `/result` to a 0-100 percent for display. */
export function fractionToPercent(fraction: number | null): number | null {
  if (fraction == null) return null
  return Math.round(fraction * 10000) / 100
}
