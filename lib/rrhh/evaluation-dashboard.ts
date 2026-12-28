import { collatorLocaleTag, dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format"
import { createElement, Fragment, type ReactNode } from "react"

import type {
  EvaluationAxisDto,
  EvaluationAxisKey,
  EvaluationDashboardDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import { readApplicationId } from "@/lib/recruiter/interview-stage"
import { isApplicationWithdrawn } from "@/lib/rrhh/application-withdrawal"
import {
  pickApplicantDisplayName,
  type VacancyApplicantLike,
} from "@/lib/rrhh/vacancy-pipeline-stats"

export const EVALUATION_AXIS_ORDER: readonly EvaluationAxisKey[] = [
  "cv",
  "technical",
  "psychometric",
  "interview",
] as const

export type EvaluationHighlightCode =
  | "no_axis_data"
  | "missing_axes"
  | "ranking_improved"
  | "ranking_declined"
  | "ranking_unchanged"
  | "tests_pending_review"
  | "tests_failed"
  | "no_tests"

const KNOWN_HIGHLIGHT_CODES: Readonly<Record<string, EvaluationHighlightCode>> = {
  no_axis_data: "no_axis_data",
  missing_axes: "missing_axes",
  ranking_improved: "ranking_improved",
  ranking_declined: "ranking_declined",
  ranking_unchanged: "ranking_unchanged",
  tests_pending_review: "tests_pending_review",
  tests_failed: "tests_failed",
  no_tests: "no_tests",
}

export type EvaluationRankingSlotState =
  | "ranked"
  | "no_score"
  | "out_of_ranking"

export interface VacancyEvaluationApplicantOption {
  applicationId: string
  displayName: string
  isWithdrawn: boolean
}

/** True when an axis has a valid numeric percent (null means no data, never 0). */
export function hasAxisData(axis: Pick<EvaluationAxisDto, "percent">): boolean {
  return axis.percent !== null && Number.isFinite(axis.percent)
}

/** Orders axes in the fixed display order: cv, technical, psychometric, interview. */
export function orderEvaluationAxes(
  axes: readonly EvaluationAxisDto[],
): EvaluationAxisDto[] {
  const byKey = new Map<EvaluationAxisKey, EvaluationAxisDto>()
  for (const axis of axes) {
    byKey.set(axis.key, axis)
  }
  return EVALUATION_AXIS_ORDER.map(
    (key) =>
      byKey.get(key) ?? {
        key,
        percent: null,
        provisional: false,
        weight: 0,
      },
  )
}

/**
 * Resolves the display state of one ranking slot (initial or final):
 * - no_score: the corresponding score is null
 * - out_of_ranking: has score, but position is null (e.g. withdrawn application)
 * - ranked: has score and a numeric position
 */
export function resolveRankingSlotState(
  hasScore: boolean,
  position: number | null,
): EvaluationRankingSlotState {
  if (!hasScore) return "no_score"
  if (position === null) return "out_of_ranking"
  return "ranked"
}

/** Convenience helper for both ranking slots of a dashboard payload. */
export function getDashboardRankingStates(dashboard: EvaluationDashboardDto): {
  initial: EvaluationRankingSlotState
  final: EvaluationRankingSlotState
} {
  const cvAxis = dashboard.axes.find((axis) => axis.key === "cv")
  const hasCvScore = cvAxis ? hasAxisData(cvAxis) : false
  const hasOverallScore =
    dashboard.overallPercent !== null &&
    Number.isFinite(dashboard.overallPercent)

  return {
    initial: resolveRankingSlotState(
      hasCvScore,
      dashboard.ranking.initialPosition,
    ),
    final: resolveRankingSlotState(
      hasOverallScore,
      dashboard.ranking.finalPosition,
    ),
  }
}

/** Maps a backend highlight code to its known i18n key, or null for unknown codes. */
export function resolveHighlightCode(
  code: string,
): EvaluationHighlightCode | null {
  return KNOWN_HIGHLIGHT_CODES[code] ?? null
}

function evaluationPercentFormatter(locale?: string | null) {
  const tag = dateLocaleTag(locale, "es-SV")
  return new Intl.NumberFormat(tag, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    useGrouping: false,
  })
}

/**
 * One decimal in es-SV. The percent sign is appended here for labels and
 * tooltips. Visible report values go through `renderEvaluationPercent`.
 * `style: "percent"` is avoided because several locales insert a space.
 */
export function formatEvaluationPercent(
  percent: number,
  locale?: string | null,
): string {
  return `${evaluationPercentFormatter(locale).format(percent)}%`
}

/** Fixed gap before "%". Same for every digit, including 1 and 4. */
export const evaluationPercentMarkStyle = {
  marginLeft: "0.06em",
  letterSpacing: "0px",
  fontKerning: "normal",
} as const

/**
 * The only visual percent in the candidate-evaluation report.
 * Proportional figures keep a "1" from looking like a space before "%".
 */
export function renderEvaluationPercent(
  percent: number,
  locale?: string | null,
): ReactNode {
  return createElement(
    Fragment,
    null,
    evaluationPercentFormatter(locale).format(percent),
    createElement(
      "span",
      {
        "data-pdf-percent": "true",
        style: evaluationPercentMarkStyle,
      },
      "%",
    ),
  )
}

export const evaluationPercentStyle = {
  whiteSpace: "nowrap",
  fontVariantNumeric: "proportional-nums",
  letterSpacing: "0px",
  fontKerning: "normal",
} as const

/** Keeps words apart in the PDF capture. html2canvas drops a space glyph otherwise. */
export const evaluationHeadingStyle = {
  wordSpacing: "0.1em",
  letterSpacing: "0px",
  fontKerning: "none",
} as const

export const evaluationPrintColorStyle = {
  WebkitPrintColorAdjust: "exact",
  printColorAdjust: "exact",
} as const

/** Extracts selectable applicant options from raw vacancy applications, omitting rows without applicationId. */
export function buildVacancyEvaluationApplicantOptions(
  rawApplicants: readonly unknown[],
): VacancyEvaluationApplicantOption[] {
  const seen = new Set<string>()
  const options: VacancyEvaluationApplicantOption[] = []

  rawApplicants.forEach((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return
    const applicant = item as VacancyApplicantLike
    const applicationId = readApplicationId(applicant)
    if (!applicationId || seen.has(applicationId)) return
    seen.add(applicationId)

    options.push({
      applicationId,
      displayName: pickApplicantDisplayName(applicant, index),
      isWithdrawn: isApplicationWithdrawn(applicant),
    })
  })

  return options
}

/**
 * Path to the evaluation overview, optionally scoped to a vacancy / application.
 * Prefer `buildEvaluationOverviewPath` for new call sites.
 */
export function buildVacancyEvaluationDashboardPath(
  vacancyId: string,
  applicationId?: string | null,
): string {
  const params = new URLSearchParams()
  const trimmedVacancy = vacancyId.trim()
  const trimmedApp = applicationId?.trim()
  if (trimmedVacancy) params.set("vacancyId", trimmedVacancy)
  if (trimmedApp) params.set("applicationId", trimmedApp)
  const query = params.toString()
  return query ? `/portal-rrhh/pruebas?${query}` : "/portal-rrhh/pruebas"
}
