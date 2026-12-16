"use client"

import { forwardRef, useMemo } from "react"
import { useLocale, useTranslations } from "next-intl"

import {
  EvaluationOverviewAxisMatrix,
  EvaluationOverviewHistogram,
  EvaluationOverviewStatusStacks,
  EvaluationOverviewTraitHeatmap,
} from "@/components/rrhh/evaluation-dashboard/evaluation-overview-charts"
import { EvaluationOverviewCorrelation } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-correlation"
import { EvaluationOverviewFindings } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-findings"
import type { EvaluationOverviewKpis } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-header"
import { EvaluationOverviewRadar } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-radar"
import { EvaluationOverviewRanking } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-ranking"
import { EvaluationOverviewSummaries } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-summaries"
import type { EvaluationDashboardVacancyOptionDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  evaluationHeadingStyle,
  evaluationPercentStyle,
  renderEvaluationPercent,
} from "@/lib/rrhh/evaluation-dashboard"
import { EVALUATION_PDF_WIDTH_PX } from "@/lib/pdf/evaluation-overview-pdf-constants"
import {
  looksLikeUuid,
  vacancyHeadingText,
  type EvaluationOverviewModel,
} from "@/lib/rrhh/candidate-evaluation-report"
import {
  hasActiveEvaluationOverviewFilters,
  type EvaluationOverviewFilters,
} from "@/lib/rrhh/evaluation-overview"

export { EVALUATION_PDF_WIDTH_PX, EVALUATION_PDF_GAP_PX } from "@/lib/pdf/evaluation-overview-pdf-constants"

export interface EvaluationOverviewPdfDocumentProps {
  model: EvaluationOverviewModel
  filters: EvaluationOverviewFilters
  vacancies: readonly EvaluationDashboardVacancyOptionDto[]
  kpis: EvaluationOverviewKpis
}

function PdfWordGaps({ text }: { text: string }) {
  const words = text.split(/\s+/).filter(Boolean)
  return (
    <table
      style={{
        display: "inline-table",
        borderCollapse: "separate",
        borderSpacing: "8px 0",
        width: "auto",
      }}
    >
      <tbody>
        <tr>
          {words.map((word, index) => (
            <td
              key={`${word}-${index}`}
              style={{ padding: 0, border: "none", whiteSpace: "nowrap" }}
            >
              {word}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}

function formatGeneratedAt(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

function KpiTile({
  label,
  value,
  format,
  sample,
}: {
  label: string
  value: number | null
  format: "int" | "score"
  sample?: number
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const score =
    format === "score" && value !== null && Number.isFinite(value) ? value : null
  const display =
    score !== null
      ? null
      : value !== null && Number.isFinite(value) && format === "int"
        ? Math.round(value).toLocaleString()
        : t("noData")
  return (
    <div
      className="rounded-xl border border-border bg-card p-3"
      style={{ boxShadow: "none" }}
    >
      <p
        className="font-display text-xl font-bold text-foreground"
        style={evaluationPercentStyle}
      >
        {score !== null ? renderEvaluationPercent(score) : display}
      </p>
      <p className="mt-1 font-sans text-xs text-foreground">{label}</p>
      {sample !== undefined && sample > 0 ? (
        <p className="font-sans text-[11px] tabular-nums text-foreground">
          {t("kpis.avgSample", { count: sample })}
        </p>
      ) : null}
    </div>
  )
}

export const EvaluationOverviewPdfDocument = forwardRef<
  HTMLDivElement,
  EvaluationOverviewPdfDocumentProps
>(function EvaluationOverviewPdfDocument(
  { model, filters, vacancies, kpis },
  ref,
) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const tFilters = useTranslations("PruebasPortal.evaluationOverview.filters")
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes.labels")
  const locale = useLocale()
  const report = model.report

  const filterLine = useMemo(() => {
    if (!hasActiveEvaluationOverviewFilters(filters)) return null
    const parts: string[] = []
    if (filters.vacancyIds.length > 0) {
      const titles = filters.vacancyIds.map((id) => {
        const reportVacancy = report.vacancies.find((vacancy) => vacancy.vacancyId === id)
        if (reportVacancy) {
          return vacancyHeadingText(
            reportVacancy,
            report.vacancies,
            t("unnamedVacancy"),
          ).text
        }
        const option = vacancies.find((vacancy) => vacancy.vacancyId === id)
        const title = option?.title.trim() ?? ""
        if (title && !looksLikeUuid(title) && title !== id) return title
        return t("unnamedVacancy")
      })
      parts.push(titles.join(", "))
    }
    if (filters.search.trim()) parts.push(filters.search.trim())
    if (filters.minScore !== 0 || filters.maxScore !== 100) {
      parts.push(
        tFilters("scoreRange", {
          min: filters.minScore,
          max: filters.maxScore,
        }),
      )
    }
    if (filters.testStatus === "none") parts.push(tFilters("testStatusNone"))
    if (filters.testStatus === "pending") parts.push(tFilters("testStatusPending"))
    if (filters.testStatus === "passed") parts.push(tFilters("testStatusPassed"))
    if (filters.testStatus === "failed") parts.push(tFilters("testStatusFailed"))
    for (const axis of filters.axesWithData) {
      parts.push(`${tFilters("axesWithData")}: ${tAxes(axis)}`)
    }
    for (const axis of filters.axesMissing) {
      parts.push(`${tFilters("axesMissing")}: ${tAxes(axis)}`)
    }
    if (filters.provisionalOnly) parts.push(tFilters("provisionalOnly"))
    if (filters.rankingChange === "improved") parts.push(tFilters("rankUp"))
    if (filters.rankingChange === "declined") parts.push(tFilters("rankDown"))
    if (filters.rankingChange === "unchanged") parts.push(tFilters("rankSame"))
    return parts.length > 0 ? parts.join(" · ") : null
  }, [filters, vacancies, report.vacancies, t, tFilters, tAxes])

  const tiles = [
    { label: t("kpis.applications"), value: kpis.totalApplications, format: "int" as const },
    { label: t("kpis.uniqueCandidates"), value: kpis.uniqueCandidates, format: "int" as const },
    {
      label: t("kpis.avgCv"),
      value: kpis.avgCv,
      format: "score" as const,
      sample: kpis.avgCvSample,
    },
    {
      label: t("kpis.avgCombined"),
      value: kpis.avgCombined,
      format: "score" as const,
      sample: kpis.avgCombinedSample,
    },
    { label: t("kpis.completed"), value: kpis.completed, format: "int" as const },
    { label: t("kpis.passed"), value: kpis.passed, format: "int" as const },
    { label: t("kpis.pendingReview"), value: kpis.pendingReview, format: "int" as const },
    { label: t("kpis.rose"), value: kpis.improved, format: "int" as const },
  ]

  return (
    <div
      ref={ref}
      className="evaluation-pdf-root bg-white text-foreground"
      style={{
        width: EVALUATION_PDF_WIDTH_PX,
        minHeight: 0,
        height: "auto",
        breakAfter: "auto",
        pageBreakAfter: "auto",
        letterSpacing: "normal",
        wordSpacing: "normal",
        fontFeatureSettings: "normal",
        fontKerning: "none",
      }}
      aria-hidden
    >
      <header data-pdf-block="true" data-pdf-keep-with-next="true">
        <h1
          className="font-display text-2xl font-bold text-foreground"
          style={evaluationHeadingStyle}
        >
          <PdfWordGaps text={t("title")} />
        </h1>
        <p className="mt-1 font-sans text-sm text-foreground">{t("lead")}</p>
        {report.generatedAt ? (
          <p className="mt-1 font-sans text-xs text-foreground">
            {t("generatedAt", {
              date: formatGeneratedAt(report.generatedAt, locale),
            })}
          </p>
        ) : null}
        <table className="mt-4 w-full table-fixed border-collapse">
          <tbody>
            {[tiles.slice(0, 4), tiles.slice(4)].map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((tile) => (
                  <td
                    key={tile.label}
                    className="align-top"
                    style={{ width: "25%", padding: 4, verticalAlign: "top" }}
                  >
                    <KpiTile
                      label={tile.label}
                      value={tile.value}
                      format={tile.format}
                      sample={"sample" in tile ? tile.sample : undefined}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </header>

      {filterLine ? (
        <p
          data-pdf-block="true"
          className="rounded-lg border border-border bg-muted/30 px-3 py-2 font-sans text-xs text-foreground"
        >
          {filterLine}
        </p>
      ) : null}

      <EvaluationOverviewRadar
        forPdf
        axesRadar={report.axesRadar}
        selectedScores={null}
        selectedLabel={null}
        isLoading={false}
      />

      <EvaluationOverviewRanking
        forPdf
        vacancies={report.vacancies}
        emptyVacancies={report.emptyVacancies}
        selectedKey={null}
        hoveredKey={null}
        sortBy={filters.sortBy}
        sortDir={filters.sortDir}
        isLoading={false}
        onSelect={() => {}}
        onHover={() => {}}
        onSortChange={() => {}}
      />

      <EvaluationOverviewHistogram
        forPdf
        distribution={report.scoreDistribution}
        isLoading={false}
      />

      <EvaluationOverviewStatusStacks
        forPdf
        vacancies={report.vacancies}
        isLoading={false}
      />

      {model.legacyPage ? (
        <EvaluationOverviewCorrelation
          forPdf
          correlation={model.legacyPage.aggregates.correlation}
          isLoading={false}
        />
      ) : null}

      <EvaluationOverviewAxisMatrix
        forPdf
        vacancies={report.vacancies}
        isLoading={false}
      />

      {model.legacyPage && model.legacyPage.items.some((item) => item.psychometricTraits.length > 0) ? (
        <EvaluationOverviewTraitHeatmap
          forPdf
          rows={model.legacyPage.items}
          hoveredId={null}
          isLoading={false}
          vacancies={report.vacancies}
        />
      ) : null}

      <EvaluationOverviewFindings
        forPdf
        findings={report.findings}
        isLoading={false}
      />

      {model.legacyPage ? (
        <EvaluationOverviewSummaries forPdf rows={model.legacyPage.items} />
      ) : null}
    </div>
  )
})
