"use client"

import { useMemo } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Info,
  Minus,
  Sparkles,
  XCircle,
} from "lucide-react"

import { EvaluationAxesRadar } from "@/components/rrhh/evaluation-dashboard/evaluation-axes-radar"
import type {
  EvaluationAxisKey,
  EvaluationDashboardDto,
  EvaluationRankingDto,
  EvaluationTestDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import {
  formatEvaluationPercent,
  getDashboardRankingStates,
  hasAxisData,
  orderEvaluationAxes,
  resolveHighlightCode,
  type EvaluationRankingSlotState,
} from "@/lib/rrhh/evaluation-dashboard"

export interface EvaluationDashboardViewProps {
  dashboard: EvaluationDashboardDto
}

function formatGeneratedAt(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

function renderRankingSlotValue(
  state: EvaluationRankingSlotState,
  position: number | null,
  total: number,
  t: ReturnType<typeof useTranslations<"PruebasPortal.evaluationDashboard">>,
): string {
  if (state === "no_score") return t("ranking.noScore")
  if (state === "out_of_ranking" || position === null) {
    return t("ranking.outOfRanking")
  }
  return t("ranking.positionOf", { position, total })
}

function RankingChangeBadge({
  ranking,
  t,
}: {
  ranking: EvaluationRankingDto
  t: ReturnType<typeof useTranslations<"PruebasPortal.evaluationDashboard">>
}) {
  if (ranking.positionChange === null) return null

  if (ranking.positionChange > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-sans text-xs font-medium text-emerald-800">
        <ArrowUpRight className="size-3.5" aria-hidden />
        {t("ranking.changeImproved", { count: ranking.positionChange })}
      </span>
    )
  }

  if (ranking.positionChange < 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-sans text-xs font-medium text-amber-900">
        <ArrowDownRight className="size-3.5" aria-hidden />
        {t("ranking.changeDeclined", {
          count: Math.abs(ranking.positionChange),
        })}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-sans text-xs font-medium text-muted-foreground">
      <Minus className="size-3.5" aria-hidden />
      {t("ranking.changeUnchanged")}
    </span>
  )
}

function TestPassBadge({
  test,
  t,
}: {
  test: EvaluationTestDto
  t: ReturnType<typeof useTranslations<"PruebasPortal.evaluationDashboard">>
}) {
  if (test.passed === true) {
    return (
      <span className="inline-flex items-center gap-1 font-sans text-xs font-medium text-emerald-800">
        <CheckCircle2 className="size-3.5" aria-hidden />
        {t("tests.passed")}
      </span>
    )
  }

  if (test.passed === false) {
    return (
      <span className="inline-flex items-center gap-1 font-sans text-xs font-medium text-red-700">
        <XCircle className="size-3.5" aria-hidden />
        {t("tests.failed")}
      </span>
    )
  }

  return (
    <span className="font-sans text-xs text-muted-foreground">
      {t("tests.notApplicable")}
    </span>
  )
}

export function EvaluationDashboardView({
  dashboard,
}: EvaluationDashboardViewProps) {
  const t = useTranslations("PruebasPortal.evaluationDashboard")
  const locale = useLocale()

  const orderedAxes = useMemo(
    () => orderEvaluationAxes(dashboard.axes),
    [dashboard.axes],
  )

  const rankingStates = useMemo(
    () => getDashboardRankingStates(dashboard),
    [dashboard],
  )

  const axisLabel = (key: EvaluationAxisKey) => t(`axes.labels.${key}`)

  const translatedHighlights = useMemo(() => {
    const missingNames = dashboard.report.missingAxisKeys
      .map((key) => t(`axes.labels.${key}`))
      .join(", ")

    return dashboard.report.highlights
      .map((rawCode) => {
        const code = resolveHighlightCode(rawCode)
        if (!code) return null

        if (code === "missing_axes") {
          return {
            key: rawCode,
            text: t("report.highlights.missing_axes", { axes: missingNames }),
          }
        }
        if (code === "ranking_improved") {
          return {
            key: rawCode,
            text: t("report.highlights.ranking_improved", {
              count: dashboard.report.positionChange ?? 0,
            }),
          }
        }
        if (code === "ranking_declined") {
          return {
            key: rawCode,
            text: t("report.highlights.ranking_declined", {
              count: Math.abs(dashboard.report.positionChange ?? 0),
            }),
          }
        }
        return {
          key: rawCode,
          text: t(`report.highlights.${code}`),
        }
      })
      .filter((item): item is { key: string; text: string } => item !== null)
  }, [dashboard.report, t])

  const formattedDate = formatGeneratedAt(dashboard.generatedAtUtc, locale)

  return (
    <div className="flex flex-col gap-6">
      <header className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-foreground">
              {dashboard.candidateName}
            </h2>
            <p className="mt-0.5 font-sans text-sm text-muted-foreground">
              {dashboard.vacancyTitle}
            </p>
          </div>
          <p className="font-sans text-xs text-muted-foreground">
            {t("generatedAt", { date: formattedDate })}
          </p>
        </div>
      </header>

      <section
        aria-labelledby="evaluation-axes-heading"
        className="grid gap-6 lg:grid-cols-12"
      >
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3
              id="evaluation-axes-heading"
              className="font-display text-base font-semibold text-foreground"
            >
              {t("axes.heading")}
            </h3>
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-right">
              <p className="font-sans text-xs text-muted-foreground">
                {t("overall.label")}
              </p>
              <p className="font-display text-lg font-bold tabular-nums text-foreground">
                {dashboard.overallPercent !== null
                  ? formatEvaluationPercent(dashboard.overallPercent)
                  : t("overall.noData")}
              </p>
            </div>
          </div>

          <EvaluationAxesRadar axes={orderedAxes} />

          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {orderedAxes.map((axis) => {
              const axisHasData = hasAxisData(axis)
              return (
                <li
                  key={axis.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-sans text-sm font-medium text-foreground">
                        {axisLabel(axis.key)}
                      </span>
                      {axis.provisional ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-sans text-xs font-medium text-amber-900">
                          <AlertTriangle className="size-3" aria-hidden />
                          {t("axes.provisional")}
                        </span>
                      ) : null}
                    </div>
                    <p className="font-sans text-xs text-muted-foreground tabular-nums">
                      {t("axes.weight", { weight: axis.weight })}
                    </p>
                  </div>
                  <span className="shrink-0 font-sans text-sm font-semibold tabular-nums text-foreground">
                    {axisHasData && axis.percent !== null
                      ? formatEvaluationPercent(axis.percent)
                      : t("axes.noData")}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="flex flex-col gap-6 lg:col-span-5">
          <section
            aria-labelledby="evaluation-ranking-heading"
            className="rounded-xl border border-border bg-card p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="evaluation-ranking-heading"
                className="font-display text-base font-semibold text-foreground"
              >
                {t("ranking.heading")}
              </h3>
              <RankingChangeBadge ranking={dashboard.ranking} t={t} />
            </div>

            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="font-sans text-xs text-muted-foreground">
                  {t("ranking.initialLabel")}
                </dt>
                <dd className="mt-1 font-display text-lg font-bold tabular-nums text-foreground">
                  {renderRankingSlotValue(
                    rankingStates.initial,
                    dashboard.ranking.initialPosition,
                    dashboard.ranking.initialRankedCount,
                    t,
                  )}
                </dd>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <dt className="font-sans text-xs text-muted-foreground">
                  {t("ranking.finalLabel")}
                </dt>
                <dd className="mt-1 font-display text-lg font-bold tabular-nums text-foreground">
                  {renderRankingSlotValue(
                    rankingStates.final,
                    dashboard.ranking.finalPosition,
                    dashboard.ranking.finalRankedCount,
                    t,
                  )}
                </dd>
              </div>
            </dl>

            <p className="mt-3 flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 font-sans text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{t("ranking.initialApproximationNote")}</span>
            </p>
          </section>

          <section
            aria-labelledby="evaluation-report-heading"
            className="rounded-xl border border-border bg-card p-5 shadow-xs"
          >
            <h3
              id="evaluation-report-heading"
              className="font-display text-base font-semibold text-foreground"
            >
              {t("report.heading")}
            </h3>

            <dl className="mt-4 grid gap-2.5 text-sm">
              {dashboard.report.strongestAxisKey ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {t("report.strongestAxis")}
                  </dt>
                  <dd className="font-medium text-foreground">
                    {axisLabel(dashboard.report.strongestAxisKey)}
                  </dd>
                </div>
              ) : null}
              {dashboard.report.weakestAxisKey ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {t("report.weakestAxis")}
                  </dt>
                  <dd className="font-medium text-foreground">
                    {axisLabel(dashboard.report.weakestAxisKey)}
                  </dd>
                </div>
              ) : null}
              {dashboard.report.missingAxisKeys.length > 0 ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">
                    {t("report.missingAxes")}
                  </dt>
                  <dd className="text-right font-medium text-foreground">
                    {dashboard.report.missingAxisKeys
                      .map((key) => axisLabel(key))
                      .join(", ")}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-4 border-t border-border pt-4">
              <p className="font-sans text-xs font-medium text-muted-foreground">
                {t("report.countsHeading")}
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-md bg-muted/40 px-2.5 py-2">
                  <dt className="font-sans text-xs text-muted-foreground">
                    {t("report.testsTotal")}
                  </dt>
                  <dd className="font-sans text-sm font-semibold tabular-nums text-foreground">
                    {dashboard.report.testsTotal}
                  </dd>
                </div>
                <div className="rounded-md bg-muted/40 px-2.5 py-2">
                  <dt className="font-sans text-xs text-muted-foreground">
                    {t("report.testsCompleted")}
                  </dt>
                  <dd className="font-sans text-sm font-semibold tabular-nums text-foreground">
                    {dashboard.report.testsCompleted}
                  </dd>
                </div>
                <div className="rounded-md bg-muted/40 px-2.5 py-2">
                  <dt className="font-sans text-xs text-muted-foreground">
                    {t("report.testsPassed")}
                  </dt>
                  <dd className="font-sans text-sm font-semibold tabular-nums text-foreground">
                    {dashboard.report.testsPassed}
                  </dd>
                </div>
                <div className="rounded-md bg-muted/40 px-2.5 py-2">
                  <dt className="font-sans text-xs text-muted-foreground">
                    {t("report.testsFailed")}
                  </dt>
                  <dd className="font-sans text-sm font-semibold tabular-nums text-foreground">
                    {dashboard.report.testsFailed}
                  </dd>
                </div>
                <div className="rounded-md bg-muted/40 px-2.5 py-2">
                  <dt className="font-sans text-xs text-muted-foreground">
                    {t("report.testsPendingReview")}
                  </dt>
                  <dd className="font-sans text-sm font-semibold tabular-nums text-foreground">
                    {dashboard.report.testsPendingReview}
                  </dd>
                </div>
              </dl>
            </div>

            {translatedHighlights.length > 0 ? (
              <div className="mt-4 border-t border-border pt-4">
                <p className="font-sans text-xs font-medium text-muted-foreground">
                  {t("report.highlightsHeading")}
                </p>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 font-sans text-sm text-foreground">
                  {translatedHighlights.map((item) => (
                    <li key={item.key}>{item.text}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {dashboard.report.aiSummaries.length > 0 ? (
              <div className="mt-4 border-t border-border pt-4">
                <p className="flex items-center gap-1.5 font-sans text-xs font-medium text-muted-foreground">
                  <Sparkles className="size-3.5" aria-hidden />
                  {t("report.aiSummariesHeading")}
                </p>
                <ul className="mt-2 space-y-2.5">
                  {dashboard.report.aiSummaries.map((summary, index) => (
                    <li
                      key={`${summary.category}-${summary.title}-${index}`}
                      className="rounded-lg border border-border bg-background p-3"
                    >
                      <p className="font-sans text-xs font-semibold text-foreground">
                        {summary.title}
                      </p>
                      <p className="mt-1 font-sans text-xs text-muted-foreground">
                        {summary.overview}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>
      </section>

      <section
        aria-labelledby="evaluation-tests-heading"
        className="rounded-xl border border-border bg-card p-5 shadow-xs"
      >
        <h3
          id="evaluation-tests-heading"
          className="flex items-center gap-2 font-display text-base font-semibold text-foreground"
        >
          <ClipboardList className="size-4 text-muted-foreground" aria-hidden />
          {t("tests.heading")}
        </h3>

        {dashboard.tests.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted-foreground">
            {t("tests.empty")}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {dashboard.tests.map((test) => {
              const showPercent =
                test.category !== "Psychometric" && test.percent !== null
              return (
                <li
                  key={test.assignmentId}
                  className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-sans text-sm font-medium text-foreground">
                        {test.title}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 font-sans text-xs text-muted-foreground">
                        {t(`tests.categories.${test.category}`)}
                      </span>
                      <span className="rounded-full border border-border px-2 py-0.5 font-sans text-xs text-foreground">
                        {t(`tests.statuses.${test.status}`)}
                      </span>
                    </div>
                    {test.provisional || test.pendingManualReview ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        {test.provisional ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-sans text-xs font-medium text-amber-900">
                            {t("tests.provisional")}
                          </span>
                        ) : null}
                        {test.pendingManualReview ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 font-sans text-xs font-medium text-amber-900">
                            {t("tests.pendingManualReview")}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="font-sans text-sm font-semibold tabular-nums text-foreground">
                      {showPercent && test.percent !== null
                        ? formatEvaluationPercent(test.percent)
                        : t("tests.notApplicable")}
                    </span>
                    <TestPassBadge test={test} t={t} />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="evaluation-traits-heading"
        className="rounded-xl border border-border bg-card p-5 shadow-xs"
      >
        <h3
          id="evaluation-traits-heading"
          className="font-display text-base font-semibold text-foreground"
        >
          {t("psychometricTraits.heading")}
        </h3>

        {dashboard.psychometricTraits.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted-foreground">
            {t("psychometricTraits.empty")}
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {dashboard.psychometricTraits.map((trait) => (
              <li
                key={trait.key}
                className="rounded-lg border border-border bg-background p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans text-sm font-medium text-foreground">
                    {trait.displayName}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 font-sans text-xs font-medium text-foreground">
                    {t(`psychometricTraits.levels.${trait.level}`)}
                  </span>
                </div>
                <p className="mt-1 font-sans text-sm font-semibold tabular-nums text-foreground">
                  {formatEvaluationPercent(trait.percent)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
