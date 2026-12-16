"use client"

import { useMemo, useState, type ReactNode } from "react"
import { useTranslations } from "next-intl"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import type { EvaluationDashboardDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  evaluationHeadingStyle,
  evaluationPercentStyle,
  evaluationPrintColorStyle,
  formatEvaluationPercent,
  renderEvaluationPercent,
} from "@/lib/rrhh/evaluation-dashboard"
import {
  CANDIDATE_EVALUATION_AXES,
  normalizeScoreBuckets,
  scoreDistributionHasData,
  scoreDistributionTotal,
  looksLikeUuid,
  scoreDistributionYMax,
  vacancyHeadingText,
  type CandidateEvaluationAxisKey,
  type CandidateEvaluationReport,
  type CandidateEvaluationVacancy,
} from "@/lib/rrhh/candidate-evaluation-report"
import { OVERVIEW_VACANCY_PREVIEW_LIMIT } from "@/lib/rrhh/evaluation-overview"

function labeledVacancy(
  vacancy: CandidateEvaluationVacancy,
  vacancies: readonly CandidateEvaluationVacancy[],
  unnamedLabel: string,
) {
  return vacancyHeadingText(vacancy, vacancies, unnamedLabel)
}

function Card({
  title,
  isLoading,
  children,
  className = "",
  pdfBlock = false,
}: {
  title: string
  isLoading?: boolean
  children: ReactNode
  className?: string
  /** When true the whole card is one PDF block (single-section charts). */
  pdfBlock?: boolean
}) {
  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 md:p-5 ${
        pdfBlock ? "shadow-none" : "shadow-xs"
      } ${className}`}
      aria-busy={isLoading || undefined}
      style={
        pdfBlock
          ? { breakInside: "avoid", pageBreakInside: "avoid", boxShadow: "none" }
          : undefined
      }
      {...(pdfBlock ? { "data-pdf-block": "true" } : {})}
    >
      <h2
        className="font-display text-base font-semibold text-foreground"
        style={pdfBlock ? evaluationHeadingStyle : undefined}
      >
        {title}
      </h2>
      <div className="mt-3 min-h-0 flex-1">
        {isLoading ? <LoadingSkeleton variant="list" rows={4} /> : children}
      </div>
    </section>
  )
}

function EmptyHint() {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  return (
    <p className="py-8 text-center font-sans text-sm text-muted-foreground">
      {t("noData")}
    </p>
  )
}

const AXIS_LABEL: Record<CandidateEvaluationAxisKey, string> = {
  cv: "cv",
  tecnica: "technical",
  psicometrica: "psychometric",
  entrevista: "interview",
}

function HistogramChart({
  distribution,
}: {
  distribution: CandidateEvaluationReport["scoreDistribution"]
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  const buckets = useMemo(
    () => normalizeScoreBuckets(distribution.buckets),
    [distribution.buckets],
  )
  if (!scoreDistributionHasData(buckets)) {
    return (
      <p className="py-8 text-center font-sans text-sm text-foreground">
        {t("histogramEmpty")}
      </p>
    )
  }
  const yMax = scoreDistributionYMax(buckets)
  const total = scoreDistributionTotal(buckets)
  const sourceKey =
    distribution.source === "cv" ? "histogramSourceCv" : "histogramSourceCombined"
  const ticks = histogramTicks(yMax)
  const plotHeight = 132
  const labelRoom = 16
  const barArea = plotHeight - labelRoom
  return (
    <div className="flex flex-col gap-3">
      <p className="font-sans text-xs text-foreground">
        {t(sourceKey, { count: total })}
      </p>
      <div data-pdf-chart="true">
        <div style={{ display: "grid", gridTemplateColumns: "32px 1fr", columnGap: 8 }}>
          <div style={{ position: "relative", height: plotHeight }}>
            {ticks.map((tick) => (
              <span
                key={tick}
                style={{
                  position: "absolute",
                  right: 0,
                  bottom: (tick / yMax) * barArea - 6,
                  fontSize: 10,
                  lineHeight: "12px",
                  fontVariantNumeric: "tabular-nums",
                  color: "#57585B",
                }}
              >
                {tick}
              </span>
            ))}
          </div>
          <div>
            <div style={{ position: "relative", height: plotHeight }}>
              {ticks.map((tick) => (
                <div
                  key={`grid-${tick}`}
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: (tick / yMax) * barArea,
                    borderTop: "1px solid #E3EADF",
                  }}
                />
              ))}
              <div style={{ display: "flex", height: "100%", position: "relative" }}>
                {buckets.map((bucket) => {
                  const barHeight = Math.round((bucket.count / yMax) * barArea)
                  return (
                    <div
                      key={bucket.range}
                      style={{ flex: 1, height: "100%", position: "relative" }}
                      aria-label={`${bucket.range}: ${bucket.count}`}
                    >
                      <span
                        style={{
                          position: "absolute",
                          left: 0,
                          right: 0,
                          bottom: Math.max(barHeight, bucket.count > 0 ? 2 : 0) + 2,
                          textAlign: "center",
                          fontSize: 10,
                          lineHeight: "12px",
                          fontVariantNumeric: "tabular-nums",
                          color: "#1A4D28",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {bucket.count}
                      </span>
                      <div
                        style={{
                          position: "absolute",
                          left: "18%",
                          right: "18%",
                          bottom: 0,
                          height: Math.max(barHeight, bucket.count > 0 ? 2 : 0),
                          backgroundColor: "#256D35",
                          borderRadius: "2px 2px 0 0",
                        }}
                      />
                    </div>
                  )
                })}
              </div>
            </div>
            <div style={{ display: "flex", marginTop: 4 }}>
              {buckets.map((bucket) => (
                <div
                  key={`${bucket.range}-label`}
                  style={{
                    flex: 1,
                    textAlign: "center",
                    fontSize: 10,
                    lineHeight: "12px",
                    color: "#57585B",
                    whiteSpace: "nowrap",
                  }}
                >
                  {bucket.range}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function histogramTicks(yMax: number): number[] {
  if (yMax <= 1) return [0, yMax]
  if (yMax <= 4) return Array.from({ length: yMax + 1 }, (_, index) => index)
  const rough = yMax / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step =
    [1, 2, 2.5, 5, 10]
      .map((factor) => factor * magnitude)
      .find((value) => value >= rough - 1e-9) ?? rough
  const ticks: number[] = []
  for (let value = 0; value < yMax - 1e-9; value += step) {
    ticks.push(Math.round(value * 100) / 100)
  }
  const last = ticks[ticks.length - 1]
  if (last !== yMax) ticks.push(yMax)
  return ticks
}

function vacancyHasTestData(vacancy: CandidateEvaluationVacancy): boolean {
  return vacancy.testsStatus.assigned > 0 || vacancy.testsStatus.completed > 0
}

function vacancyHasAxisData(vacancy: CandidateEvaluationVacancy): boolean {
  return CANDIDATE_EVALUATION_AXES.some((key) => vacancy.avgByAxis[key].value !== null)
}

function VacancyExpandControl({
  total,
  expanded,
  onToggle,
}: {
  total: number
  expanded: boolean
  onToggle: () => void
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  if (total <= OVERVIEW_VACANCY_PREVIEW_LIMIT) return null
  return (
    <button
      type="button"
      className="mt-3 inline-flex min-h-11 items-center font-sans text-sm font-medium text-vo-purple hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {expanded
        ? t("viewFewerVacancies")
        : t("viewAllVacancies", { count: total })}
    </button>
  )
}

function StatusStacks({
  vacancies,
  forPdf = false,
}: {
  vacancies: readonly CandidateEvaluationVacancy[]
  forPdf?: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const [expanded, setExpanded] = useState(false)
  const ranked = useMemo(
    () => vacancies.filter(vacancyHasTestData),
    [vacancies],
  )
  const visible = forPdf || expanded
    ? ranked
    : ranked.slice(0, OVERVIEW_VACANCY_PREVIEW_LIMIT)
  if (ranked.length === 0) return <EmptyHint />

  return (
    <div>
      <ul className="flex flex-col" style={{ gap: forPdf ? 0 : 12 }}>
        {visible.map((vacancy) => {
          const { assigned, completed, pending, approved } = vacancy.testsStatus
          const percent = assigned > 0 ? (completed / assigned) * 100 : null
          const completedWidth = assigned > 0 ? (completed / assigned) * 100 : 0
          const summary = t("statusRatio", { completed, assigned })
          const heading = labeledVacancy(
            vacancy,
            vacancies,
            tOverview("unnamedVacancy"),
          )
          return (
            <li
              key={vacancy.vacancyId}
              style={forPdf ? { marginBottom: 12 } : undefined}
              {...(forPdf
                ? { "data-pdf-block": "true", "data-pdf-group": "status" }
                : {})}
            >
              <p
                className={`font-sans text-sm font-semibold whitespace-normal break-words ${
                  heading.muted ? "text-muted-foreground" : "text-foreground"
                }`}
                style={evaluationHeadingStyle}
              >
                {heading.text}
              </p>
              <p
                className="mt-1 font-sans text-sm font-medium text-foreground"
                style={evaluationPercentStyle}
              >
                {summary}
                {percent !== null ? (
                  <>
                    {" · "}
                    {renderEvaluationPercent(percent)}
                  </>
                ) : null}
              </p>
              <p className="mt-0.5 font-sans text-xs text-muted-foreground">
                {t("statusPendingCount", { count: pending })}
                {" · "}
                {t("statusApprovedCount", { count: approved })}
              </p>
              <div
                role="img"
                aria-label={`${summary}${percent !== null ? `, ${formatEvaluationPercent(percent)}` : ""}`}
                style={{
                  height: 10,
                  width: "100%",
                  overflow: "hidden",
                  borderRadius: 999,
                  backgroundColor: "#E7F5DE",
                }}
              >
                <div
                  style={{
                    height: 10,
                    width: `${completedWidth}%`,
                    backgroundColor: "#256D35",
                  }}
                />
              </div>
            </li>
          )
        })}
      </ul>
      {!forPdf ? (
        <VacancyExpandControl
          total={ranked.length}
          expanded={expanded}
          onToggle={() => setExpanded((current) => !current)}
        />
      ) : null}
    </div>
  )
}

function MatrixCell({
  axisLabel,
  value,
  n,
}: {
  axisLabel: string
  value: number | null
  n: number
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const tCharts = useTranslations("PruebasPortal.evaluationOverview.charts")
  const valueText =
    value === null || !Number.isFinite(value) ? t("emDash") : formatEvaluationPercent(value)
  const tooltip =
    value === null
      ? tCharts("matrixEmptyTooltip", { axis: axisLabel })
      : tCharts("matrixTooltip", { axis: axisLabel, value: valueText, count: n })
  return (
    <td
      data-matrix-cell="stacked"
      className="evaluation-matrix-cell"
      title={tooltip}
      aria-label={tooltip}
      style={{
        boxSizing: "border-box",
        padding: "6px 8px",
        verticalAlign: "middle",
        backgroundColor: value === null ? "transparent" : "rgba(110, 185, 64, 0.12)",
        ...evaluationPrintColorStyle,
      }}
    >
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <tbody>
          <tr>
            <td
              style={{
                padding: 0,
                border: "none",
                textAlign: "center",
                fontSize: 13,
                lineHeight: "16px",
                color: "#1F2933",
                ...evaluationPercentStyle,
              }}
            >
              {value === null || !Number.isFinite(value)
                ? valueText
                : renderEvaluationPercent(value)}
            </td>
          </tr>
          <tr>
            <td
              style={{
                padding: "2px 0 0",
                border: "none",
                textAlign: "center",
                fontSize: 10,
                lineHeight: "12px",
                color: "#57585B",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
              }}
            >
              {tCharts("matrixSample", { count: n })}
            </td>
          </tr>
        </tbody>
      </table>
    </td>
  )
}

function AxisMatrix({
  vacancies,
  forPdf = false,
  title,
}: {
  vacancies: readonly CandidateEvaluationVacancy[]
  forPdf?: boolean
  title?: string
}) {
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes.labels")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const [expanded, setExpanded] = useState(false)
  const ranked = useMemo(
    () => vacancies.filter(vacancyHasAxisData),
    [vacancies],
  )
  const visible = forPdf || expanded ? ranked : ranked.slice(0, OVERVIEW_VACANCY_PREVIEW_LIMIT)
  if (ranked.length === 0) return <EmptyHint />

  const headerRow = (
    <tr className="border-b border-border font-sans text-xs text-foreground">
      <th className="py-2 pr-2 text-left font-medium" />
      {CANDIDATE_EVALUATION_AXES.map((axis) => (
        <th key={axis} className="px-2 py-2 text-center font-medium">
          {tAxes(AXIS_LABEL[axis])}
        </th>
      ))}
    </tr>
  )

  return (
    <div {...(forPdf ? { "data-pdf-block": "true" } : {})}>
      {title ? (
        <h2 className="mb-3 font-display text-base font-semibold text-foreground">
          {title}
        </h2>
      ) : null}
      <div className={forPdf ? undefined : "overflow-x-auto"}>
        <table
          className="w-full table-fixed border-collapse text-left"
          style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse" }}
        >
          <colgroup>
            <col style={{ width: "28%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "18%" }} />
          </colgroup>
          <thead className="[display:table-header-group] bg-card">{headerRow}</thead>
          <tbody>
            {visible.map((row) => {
              const heading = labeledVacancy(row, vacancies, tOverview("unnamedVacancy"))
              return (
              <tr key={row.vacancyId} className="break-inside-avoid border-b border-border/70">
            <td
              className={`py-2 pr-2 font-sans text-sm font-medium whitespace-normal break-words ${
                heading.muted ? "text-muted-foreground" : "text-foreground"
              }`}
            >
              {heading.text}
            </td>
                {CANDIDATE_EVALUATION_AXES.map((axisKey) => {
                  const cell = row.avgByAxis[axisKey]
                  return (
                    <MatrixCell
                      key={axisKey}
                      axisLabel={tAxes(AXIS_LABEL[axisKey])}
                      value={cell.value}
                      n={cell.n}
                    />
                  )
                })}
              </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!forPdf ? (
        <VacancyExpandControl
          total={ranked.length}
          expanded={expanded}
          onToggle={() => setExpanded((current) => !current)}
        />
      ) : null}
    </div>
  )
}

function collectTraitColumns(
  rows: readonly EvaluationDashboardDto[],
): { key: string; displayName: string }[] {
  const seen = new Map<string, string>()
  for (const row of rows) {
    for (const trait of row.psychometricTraits) {
      if (!seen.has(trait.key)) seen.set(trait.key, trait.displayName)
    }
  }
  return Array.from(seen.entries()).map(([key, displayName]) => ({
    key,
    displayName,
  }))
}

function traitVacancyHeading(
  row: EvaluationDashboardDto,
  vacancies: readonly CandidateEvaluationVacancy[],
  unnamedLabel: string,
) {
  const vacancy = vacancies.find((item) => item.vacancyId === row.vacancyId)
  if (vacancy) return labeledVacancy(vacancy, vacancies, unnamedLabel)
  const title = row.vacancyTitle.trim()
  if (!title || title === row.vacancyId || looksLikeUuid(title)) {
    return { text: unnamedLabel, muted: true }
  }
  return { text: title, muted: false }
}

function TraitHeatmap({
  rows,
  hoveredId,
  forPdf = false,
  title,
  vacancies,
}: {
  rows: readonly EvaluationDashboardDto[]
  hoveredId: string | null
  forPdf?: boolean
  title?: string
  vacancies: readonly CandidateEvaluationVacancy[]
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const tLevels = useTranslations(
    "PruebasPortal.evaluationDashboard.psychometricTraits.levels",
  )
  const columns = useMemo(() => collectTraitColumns(rows), [rows])

  if (columns.length === 0 || rows.length === 0) return <EmptyHint />

  const levelClass = {
    low: "bg-muted text-muted-foreground",
    medium: "bg-ats-arena text-foreground",
    high: "bg-[color:var(--color-green-primary)]/25 text-[color:var(--color-green-deep)]",
  } as const

  const headerCells = (
    <tr className="border-b border-border font-sans text-xs text-muted-foreground">
      <th
        className={`${forPdf ? "" : "sticky left-0 bg-card"} py-2 pr-2 font-medium`}
      >
        {t("ranking.name")}
      </th>
      {columns.map((column) => (
        <th
          key={column.key}
          className="px-2 py-2 text-center font-medium whitespace-normal"
        >
          {column.displayName}
        </th>
      ))}
    </tr>
  )

  if (forPdf) {
    return (
      <div className="flex flex-col gap-0">
        <div
          data-pdf-block="true"
          data-pdf-group="traits"
          data-pdf-repeat="true"
        >
          {title ? (
            <h2 className="mb-3 font-display text-base font-semibold text-foreground">
              {title}
            </h2>
          ) : null}
          <table className="w-full border-collapse text-left">
            <thead className="bg-card">{headerCells}</thead>
          </table>
        </div>
        {rows.map((row) => {
          const byKey = new Map(
            row.psychometricTraits.map((trait) => [trait.key, trait]),
          )
          return (
            <div
              key={row.applicationId}
              data-pdf-block="true"
              data-pdf-group="traits"
            >
              <table className="w-full border-collapse text-left">
                <tbody>
                  <tr className="border-b border-border/70">
                    <td className="py-2 pr-2 font-sans text-sm font-medium text-foreground whitespace-normal break-words">
                      <span className="block">{row.candidateName}</span>
                      {(() => {
                        const heading = traitVacancyHeading(
                          row,
                          vacancies,
                          t("unnamedVacancy"),
                        )
                        return (
                          <span
                            className={`block text-xs ${
                              heading.muted
                                ? "font-medium text-muted-foreground"
                                : "text-foreground"
                            }`}
                          >
                            {heading.text}
                          </span>
                        )
                      })()}
                    </td>
                    {columns.map((column) => {
                      const trait = byKey.get(column.key)
                      return (
                        <td key={column.key} className="px-2 py-2 text-center">
                          {trait ? (
                            <span
                              className={`inline-flex min-w-[3rem] justify-center rounded-md px-2 py-1 font-sans text-[10px] font-medium ${
                                levelClass[
                                  trait.level as keyof typeof levelClass
                                ] ?? levelClass.medium
                              }`}
                            >
                              {tLevels(trait.level)}
                            </span>
                          ) : (
                            <span className="font-sans text-xs text-muted-foreground">
                              {t("noData")}
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full min-w-[32rem] border-collapse text-left">
        <thead className="sticky top-0 bg-card">{headerCells}</thead>
        <tbody>
          {rows.map((row) => {
            const byKey = new Map(
              row.psychometricTraits.map((trait) => [trait.key, trait]),
            )
            const highlighted = row.applicationId === hoveredId
            return (
              <tr
                key={row.applicationId}
                className={`border-b border-border/70 ${
                  highlighted ? "bg-ats-arena" : ""
                }`}
              >
                <td className="sticky left-0 bg-inherit py-2 pr-2 font-sans text-sm font-medium text-foreground">
                  <span className="block truncate">{row.candidateName}</span>
                  {(() => {
                    const heading = traitVacancyHeading(
                      row,
                      vacancies,
                      t("unnamedVacancy"),
                    )
                    return (
                      <span
                        className={`block truncate text-xs ${
                          heading.muted
                            ? "font-medium text-muted-foreground"
                            : "text-foreground"
                        }`}
                      >
                        {heading.text}
                      </span>
                    )
                  })()}
                </td>
                {columns.map((column) => {
                  const trait = byKey.get(column.key)
                  return (
                    <td key={column.key} className="px-2 py-2 text-center">
                      {trait ? (
                        <span
                          className={`inline-flex min-w-[3rem] justify-center rounded-md px-2 py-1 font-sans text-[10px] font-medium ${
                            levelClass[
                              trait.level as keyof typeof levelClass
                            ] ?? levelClass.medium
                          }`}
                        >
                          {tLevels(trait.level)}
                        </span>
                      ) : (
                        <span className="font-sans text-xs text-muted-foreground">
                          {t("noData")}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function EvaluationOverviewHistogram({
  distribution,
  isLoading,
  className,
  forPdf = false,
}: {
  distribution: CandidateEvaluationReport["scoreDistribution"]
  isLoading: boolean
  className?: string
  forPdf?: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  return (
    <Card
      title={t("histogram")}
      isLoading={isLoading}
      className={className}
      pdfBlock={forPdf}
    >
      <HistogramChart distribution={distribution} />
    </Card>
  )
}

export function EvaluationOverviewStatusStacks({
  vacancies,
  isLoading,
  className,
  forPdf = false,
}: {
  vacancies: readonly CandidateEvaluationVacancy[]
  isLoading: boolean
  className?: string
  forPdf?: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  if (forPdf) {
    return (
      <section
        className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className ?? ""}`}
      >
        <h2
          className="mb-3 font-display text-base font-semibold text-foreground"
          data-pdf-block="true"
          data-pdf-group="status"
          data-pdf-repeat="true"
          data-pdf-keep-with-next="true"
          style={{ breakAfter: "avoid", pageBreakAfter: "avoid", ...evaluationHeadingStyle }}
        >
          {t("status")}
        </h2>
        <div className="mt-3">
          {isLoading ? (
            <LoadingSkeleton variant="list" rows={4} />
          ) : (
            <StatusStacks vacancies={vacancies} forPdf />
          )}
        </div>
      </section>
    )
  }
  return (
    <Card title={t("status")} isLoading={isLoading} className={className}>
      <StatusStacks vacancies={vacancies} />
    </Card>
  )
}

export function EvaluationOverviewAxisMatrix({
  vacancies,
  isLoading,
  className,
  forPdf = false,
}: {
  vacancies: readonly CandidateEvaluationVacancy[]
  isLoading: boolean
  className?: string
  forPdf?: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  if (forPdf) {
    return (
      <section
        className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className ?? ""}`}
      >
        {isLoading ? (
          <LoadingSkeleton variant="list" rows={4} />
        ) : (
          <AxisMatrix vacancies={vacancies} forPdf title={t("matrix")} />
        )}
      </section>
    )
  }
  return (
    <Card title={t("matrix")} isLoading={isLoading} className={className}>
      <AxisMatrix vacancies={vacancies} />
    </Card>
  )
}

export function EvaluationOverviewTraitHeatmap({
  rows,
  hoveredId,
  isLoading,
  className,
  forPdf = false,
  vacancies = [],
}: {
  rows: readonly EvaluationDashboardDto[]
  hoveredId: string | null
  isLoading: boolean
  className?: string
  forPdf?: boolean
  vacancies?: readonly CandidateEvaluationVacancy[]
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  if (forPdf) {
    return (
      <section
        className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}
      >
        {isLoading ? (
          <LoadingSkeleton variant="list" rows={4} />
        ) : (
          <TraitHeatmap
            rows={rows}
            hoveredId={hoveredId}
            forPdf
            title={t("heatmap")}
            vacancies={vacancies}
          />
        )}
      </section>
    )
  }
  return (
      <Card title={t("heatmap")} isLoading={isLoading} className={className}>
      <TraitHeatmap rows={rows} hoveredId={hoveredId} vacancies={vacancies} />
    </Card>
  )
}
